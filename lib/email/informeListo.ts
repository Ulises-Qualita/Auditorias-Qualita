import "server-only";

import { nivelDeScore, type Nivel } from "@/lib/diagnostico/results";
import { createAdminClient } from "@/lib/supabase/admin";
import { comoSeEscribe } from "@/lib/diagnostico/nombre";
import { mailInformeListo, type DatosInforme } from "./contenidos";
import { firmaGuardada, textosDe } from "./guardados";
import type { Mail, Puntaje } from "./plantilla";

/** El envío del mail del informe (el texto está en contenidos.ts), con el link a /d/[token].
 *
 *  Lo dispara la función de Inngest en su propio step, después de "analyze":
 *  si el envío falla se reintenta solo el mail, sin volver a correr (ni pagar)
 *  el análisis. Y el `Idempotency-Key` de Resend garantiza que un reintento no
 *  mande el mismo mail dos veces.
 *
 *  Va por la API HTTP de Resend con fetch, sin SDK: es una sola llamada.
 *
 *  Variables:
 *  - RESEND_API_KEY: sin ella no se envía nada (queda un warning). En local
 *    permite correr el flujo entero sin mandar mails reales.
 *  - EMAIL_FROM: la dirección que manda, con un dominio verificado en Resend
 *    (ej. auditorias@qualita.studio). El nombre lo pone el código: siempre
 *    "Qualita Studio" (conNombre).
 *  - APP_URL: la URL pública de la app, para armar el link. El job corre
 *    fuera de un request, así que no hay `origin` del que sacarla. */

const ENDPOINT = "https://api.resend.com/emails";
/** El remitente (auditorias@) es una cuenta sin casilla: no puede recibir. */
export const RESPONDER_A = "matias@qualita.studio";

export type ResultadoMail =
  | { enviado: true; id: string | null }
  | { enviado: false; motivo: string };

/** Error que vale la pena reintentar (red, 429, 5xx de Resend). Lo demás
 *  (dominio sin verificar, email inválido, falta configuración) da igual a la
 *  segunda: se devuelve como `enviado: false` y queda en el log del step. */
export class ErrorMailTransitorio extends Error {}

/** Qué falta para poder mandar mails. Lista vacía = está todo. Solo nombres
 *  de variables, nunca sus valores: lo muestra la consola. */
export function configuracionFaltante(): string[] {
  return [
    !process.env.RESEND_API_KEY?.trim() && "RESEND_API_KEY",
    !process.env.EMAIL_FROM?.trim() && "EMAIL_FROM",
    !process.env.APP_URL?.trim() && "APP_URL",
  ].filter((v): v is string => Boolean(v));
}

/** El nombre que ve quien recibe el mail. */
export const NOMBRE_REMITENTE = "Qualita Studio";

/** El remitente siempre se ve como "Qualita Studio": de EMAIL_FROM se usa
 *  solo la dirección. Cargado como email solo (auditorias@…), Gmail mostraba
 *  "auditorias"; si trae otro nombre, se reemplaza. */
export function conNombre(remitente: string): string {
  const limpio = remitente.trim();
  const direccion = limpio.match(/<([^<>]+)>/)?.[1]?.trim() ?? limpio;
  return direccion ? `${NOMBRE_REMITENTE} <${direccion}>` : "";
}

export function configuracion() {
  return {
    apiKey: process.env.RESEND_API_KEY?.trim() ?? "",
    remitente: conNombre(process.env.EMAIL_FROM ?? ""),
    appUrl: process.env.APP_URL?.trim().replace(/\/+$/, "") ?? "",
  };
}

export async function enviarInformeListo(diagnosticId: string): Promise<ResultadoMail> {
  const faltan = configuracionFaltante();
  if (faltan.length > 0) {
    console.warn(`[email] no se envía el informe de ${diagnosticId}: falta ${faltan.join(", ")}`);
    return { enviado: false, motivo: `Falta configurar ${faltan.join(", ")}` };
  }

  const datos = await cargarDatos(diagnosticId);
  if ("motivo" in datos) return { enviado: false, motivo: datos.motivo };

  const { appUrl } = configuracion();
  const contenido = mailInformeListo(
    { ...datos, link: `${appUrl}/d/${datos.token}` },
    { textos: await textosDe("informe"), firma: await firmaGuardada(), base: appUrl },
  );
  // Un mail por diagnóstico: si Inngest reintenta el step, Resend reconoce la
  // clave y no lo manda de nuevo.
  const resultado = await mandar(datos.email, contenido, `informe-listo-${diagnosticId}`);
  if (!resultado.enviado) console.error(`[email] informe ${diagnosticId}: ${resultado.motivo}`);
  return resultado;
}

/** La llamada a Resend. Tira ErrorMailTransitorio ante red caída, 429 o 5xx;
 *  cualquier otro rechazo vuelve como `enviado: false` con el motivo. */
export async function mandar(
  para: string,
  contenido: Mail,
  idempotencia: string,
): Promise<ResultadoMail> {
  const { apiKey, remitente } = configuracion();

  let respuesta: Response;
  try {
    respuesta = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencia,
      },
      body: JSON.stringify({
        from: remitente,
        to: [para],
        reply_to: RESPONDER_A,
        subject: contenido.asunto,
        html: contenido.html,
        text: contenido.texto,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    const detalle = error instanceof Error ? error.message : "error de red";
    throw new ErrorMailTransitorio(`Resend no respondió: ${detalle}`);
  }

  if (respuesta.status === 429 || respuesta.status >= 500) {
    throw new ErrorMailTransitorio(`Resend respondió ${respuesta.status}`);
  }

  const cuerpo = (await respuesta.json().catch(() => null)) as
    | { id?: string; message?: string; name?: string }
    | null;

  // Con esta clave ya salió un mail, con otro texto: alguien lo editó entre un
  // intento y el siguiente. El cliente ya lo tiene.
  if (respuesta.status === 409 && cuerpo?.name === "invalid_idempotent_request") return { enviado: true, id: null };

  if (!respuesta.ok) {
    return {
      enviado: false,
      motivo: `Resend rechazó el envío (${respuesta.status}): ${cuerpo?.message ?? "sin detalle"}`,
    };
  }

  return { enviado: true, id: cuerpo?.id ?? null };
}

const COLOR_NIVEL: Record<Nivel["id"], string> = {
  inicial: "#e0492f",
  en_desarrollo: "#b57400",
  solido: "#1f9d63",
};

export function puntajeDe(score: number | null): Puntaje | null {
  if (score === null) return null;
  const { id, label } = nivelDeScore(score);
  return { valor: score, nivel: label, color: COLOR_NIVEL[id] };
}

type DatosMail = Omit<DatosInforme, "link"> & { email: string; token: string };

async function cargarDatos(diagnosticId: string): Promise<DatosMail | { motivo: string }> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("diagnostics")
    .select("status, score_general, titulo:results->facts->seo->>title, titular:results->tesis->>titular, bajada:results->tesis->>bajada, companies(name, contact_name, contact_email), share_tokens(token)")
    .eq("id", diagnosticId)
    .maybeSingle();

  if (error) throw new ErrorMailTransitorio(`No se pudo leer el diagnóstico: ${error.message}`);
  if (!data) return { motivo: "El diagnóstico no existe" };

  // Solo se avisa lo que el cliente ya puede abrir.
  if (data.status !== "preliminary" && data.status !== "sent") {
    return { motivo: `El diagnóstico está en '${data.status}', no hay informe que mandar` };
  }

  // Los joins vienen como objeto o array según cómo infiera el cliente.
  const empresa = Array.isArray(data.companies) ? data.companies[0] : data.companies;
  const share = Array.isArray(data.share_tokens) ? data.share_tokens[0] : data.share_tokens;

  // Los diagnósticos internos no tienen contacto: no hay a quién escribirle.
  if (!empresa?.contact_email) return { motivo: "Sin email de contacto (diagnóstico interno)" };
  if (!share?.token) return { motivo: "El diagnóstico no tiene link público" };

  return {
    email: empresa.contact_email,
    contacto: empresa.contact_name ?? null,
    empresa: comoSeEscribe(empresa.name, [data.titulo]),
    token: share.token,
    puntaje: puntajeDe(data.score_general),
    // Los informes de antes de analysis-2.0.0 no la tienen.
    tesis: data.titular && data.bajada ? { titular: data.titular, bajada: data.bajada } : null,
  };
}
