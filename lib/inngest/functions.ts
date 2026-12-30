import { NonRetriableError } from "inngest";
import { medirInstagram, medirMercado, medirRecorrido, medirVelocidad } from "@/lib/analysis/analyze";
import type { Recorrido } from "@/lib/analysis/collectors/crawlSite";
import type { InstagramMedido } from "@/lib/analysis/collectors/instagram";
import type { DatosMercado } from "@/lib/analysis/collectors/mercado";
import type { PageSpeedFacts } from "@/lib/analysis/collectors/pageSpeed";
import { enviarInformeListo, ErrorMailTransitorio } from "@/lib/email/informeListo";
import { avisoAuditoriaFallida } from "@/lib/email/contenidos";
import { avisarEquipo } from "@/lib/email/pagos";
import { reservarReintento } from "@/lib/pagos/pagos";
import { createAdminClient } from "@/lib/supabase/admin";
import { analizarPorPasos } from "./analisisPorPasos";
import { diagnosticRequested, inngest } from "./client";

/** Cuántos análisis corren a la vez. El techo real es el costo de la API de
 *  Claude, no la CPU: con `ANALYSIS_MODE=live` cada corrida es una llamada
 *  paga. Subilo cuando el volumen lo pida y el gasto esté medido. */
const CONCURRENCIA = 3;

/** Reintentos ANTE FALLOS TRANSITORIOS, por step. Con 3, Inngest corre cada
 *  step hasta 4 veces con backoff exponencial. Como cada step queda
 *  memorizado, reintentar uno no repite los anteriores: una caída de la base
 *  al guardar no vuelve a pagar las búsquedas. */
const REINTENTOS = 3;

/** Cuánto esperar antes de relanzar una auditoría paga que falló: lo que suele
 *  fallar (un sitio caído, una API saturada) necesita un rato para volver. */
const ESPERA_REINTENTO_MS = 10 * 60_000;

/** De quién es el diagnóstico, para avisar. null si es interno o no existe. */
async function datosDeAviso(diagnosticId: string) {
  const { data, error } = await createAdminClient()
    .from("diagnostics")
    .select("status, origen, results, companies(name, contact_email)")
    .eq("id", diagnosticId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el diagnóstico: ${error.message}`);
  if (!data || data.origen === "consola") return null;
  const empresa = Array.isArray(data.companies) ? data.companies[0] : data.companies;
  return {
    status: data.status as string,
    motivo: String((data.results as { error?: unknown } | null)?.error ?? "sin detalle").slice(0, 400),
    empresa: empresa?.name ?? "una empresa",
    email: empresa?.contact_email ?? "sin email",
  };
}

/** Una auditoría de un cliente falló. La primera vez se relanza sola; si
 *  vuelve a fallar, se le avisa al equipo. Las internas no hacen nada: quien
 *  las pidió está mirando la consola. */
async function resolverFallo(
  diagnosticId: string,
  step: { run: (id: string, fn: () => Promise<unknown>) => Promise<unknown> },
): Promise<void> {
  const relanzada = await step.run("relanzar", async () => {
    const datos = await datosDeAviso(diagnosticId);
    // Si el informe está listo, lo que falló fue el mail: no se paga de nuevo.
    if (datos?.status !== "failed" || !(await reservarReintento(diagnosticId))) return false;
    const { error } = await createAdminClient()
      .from("diagnostics")
      .update({ status: "pending", updated_at: new Date().toISOString() })
      .eq("id", diagnosticId)
      .eq("status", "failed");
    if (error) throw new Error(`No se pudo relanzar: ${error.message}`);
    return true;
  });

  if (relanzada) {
    await step.run("evento-relanzar", async () => {
      await inngest.send(diagnosticRequested.create({ diagnosticId }, { ts: Date.now() + ESPERA_REINTENTO_MS }));
      return true;
    });
    return;
  }

  await step.run("avisar-equipo", async () => {
    const datos = await datosDeAviso(diagnosticId);
    if (!datos) return null;
    const listo = datos.status === "preliminary" || datos.status === "sent";
    const aviso = listo
      ? {
          asunto: `El informe de ${datos.empresa} está listo, pero el mail no salió`,
          parrafos: [`Hay que mandarle el link a ${datos.email}.`],
        }
      : avisoAuditoriaFallida(datos);
    return avisarEquipo(
      aviso.asunto,
      aviso.parrafos,
      `fallo-${diagnosticId}-${new Date().toISOString().slice(0, 13)}`,
      `/app/diagnosticos/${diagnosticId}`,
    );
  });
}

/** El análisis del diagnóstico, fuera del request y partido en steps (ver
 *  analisisPorPasos.ts): cada llamada a Claude es un `step.ai.infer`, que la
 *  hace el servidor de Inngest mientras la función espera pausada. Así
 *  ninguna llamada larga corre adentro de la función ni choca con el
 *  `maxDuration` de /api/inngest.
 *
 *  Los errores:
 *  - transitorio (red, la base, la API de Anthropic) → el step tira un Error
 *    común e Inngest reintenta solo ese step;
 *  - permanente (el diagnóstico no existe, la respuesta no validó tras las
 *    correcciones) → se escribe 'failed' enseguida y `NonRetriableError`.
 *  Si un fallo transitorio agota los reintentos, `onFailure` escribe el
 *  'failed': mientras quedaban reintentos el cliente seguía viendo la
 *  pantalla de análisis, no un fallo que se podía reparar solo. */
export const runAnalysisFn = inngest.createFunction(
  {
    id: "run-analysis",
    retries: REINTENTOS,
    concurrency: { limit: CONCURRENCIA },
    triggers: [diagnosticRequested],
    onFailure: async ({ event, error, step }) => {
      const diagnosticId = event.data.event.data.diagnosticId;
      // Solo si sigue en curso: un fallo permanente ya dejó su motivo, y no
      // hay que pisarlo con uno más genérico.
      await createAdminClient()
        .from("diagnostics")
        .update({
          status: "failed",
          results: { error: error.message, fallo_en: new Date().toISOString() },
          updated_at: new Date().toISOString(),
        })
        .eq("id", diagnosticId)
        .in("status", ["pending", "analyzing"]);

      await resolverFallo(diagnosticId, step);
    },
  },
  async ({ event, step }) => {
    const { diagnosticId } = event.data;

    // PageSpeed va primero y aparte: tarda ~50 s. Nunca tira, así que se
    // memoriza en la primera corrida. (El step devuelve JSON: el tipo se
    // reafirma porque Inngest lo serializa.)
    const velocidad = (await step.run("pagespeed", () =>
      medirVelocidad(diagnosticId),
    )) as PageSpeedFacts | null;

    // El recorrido del sitio, también aparte y tampoco tira.
    const recorrido = (await step.run("recorrido", () =>
      medirRecorrido(diagnosticId),
    )) as Recorrido | null;

    // Los anuncios y la ficha de la empresa (SerpApi y Apify). Tampoco tira: sin
    // cupo, esos datos quedan "a validar" y la auditoría sigue.
    // A la par, su Instagram: tampoco tira.
    const [mercado, instagram] = (await Promise.all([
      step.run("mercado", () => medirMercado(diagnosticId, recorrido)),
      step.run("instagram", () => medirInstagram(diagnosticId)),
    ])) as [DatosMercado | null, InstagramMedido | null];

    const resultado = await analizarPorPasos(step, diagnosticId, velocidad, recorrido, mercado, instagram);

    // El mail con el link, en su propio step: si Resend falla se reintenta
    // solo esto (el análisis ya quedó memorizado). Un fallo permanente —dominio
    // sin verificar, diagnóstico interno sin email— no tira: vuelve como
    // `enviado: false` y se ve en el dashboard de Inngest.
    const mail = await step.run("email", async () => {
      try {
        return await enviarInformeListo(diagnosticId);
      } catch (error) {
        if (error instanceof ErrorMailTransitorio) throw error;
        const detalle = error instanceof Error ? error.message : "error desconocido";
        throw new NonRetriableError(`No se pudo enviar el mail: ${detalle}`);
      }
    });

    // El análisis salió bien pero el cliente no se entera: lo tiene que ver alguien.
    if (!mail.enviado) {
      await step.run("aviso-mail", async () => {
        const datos = await datosDeAviso(diagnosticId);
        if (!datos) return null;
        return avisarEquipo(
          `El informe de ${datos.empresa} está listo, pero el mail no salió`,
          [`Había que mandárselo a ${datos.email}. Motivo: ${mail.motivo}`],
          `mail-${diagnosticId}`,
          `/app/diagnosticos/${diagnosticId}`,
        );
      });
    }

    return { diagnosticId, scores: resultado.scores, mail };
  },
);

export const functions = [runAnalysisFn];
