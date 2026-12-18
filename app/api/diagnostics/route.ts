import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CIERRE,
  EQUIPO,
  FACTURACION,
  INVERSION,
  OTRA_PROVINCIA,
  PROVINCIAS,
  provinciaDe,
  ROLES,
  VENDE,
  ZONAS,
  type Perfil,
} from "@/lib/diagnostico/perfil";
import {
  errorDeSitio,
  esRedValida,
  esWhatsappValido,
  LARGOS,
  normalizarRed,
  sanitizarCompetidores,
} from "@/lib/diagnostico/validacion";
import { diagnosticRequested, inngest } from "@/lib/inngest/client";
import {
  esDeOtroSitio,
  ipDe,
  leerJsonConTope,
  verificarCaptcha,
} from "@/lib/seguridad/formulario";
import { avisarEquipo } from "@/lib/email/pagos";
import { liberarPago, usarPago } from "@/lib/pagos/pagos";
import { createAdminClient } from "@/lib/supabase/admin";

// La secret key de Supabase no corre en edge.
export const runtime = "nodejs";
// El análisis ya no corre acá (lo ejecuta Inngest en /api/inngest), así que
// esta ruta solo hace 4 escrituras y publica un evento. El techo alto queda
// como red de seguridad, no porque haga falta.
export const maxDuration = 60;

/** String obligatorio con UN solo mensaje: zod distingue "no vino el campo"
 *  (error de tipo) de "vino vacío" (error de longitud), y al usuario le da lo
 *  mismo. Los caracteres de control se sacan: este texto llega al análisis. */
const texto = (mensaje: string, max: number) =>
  z
    .string({ error: mensaje })
    .max(max, "Uno de los datos es demasiado largo")
    .transform((v) => v.replace(/\p{Cc}+/gu, " ").trim())
    .pipe(z.string().min(1, mensaje));

/** Lo que manda el form. Las opciones y los criterios finos son los mismos que
 *  usa la pantalla (lib/diagnostico/perfil.ts y validacion.ts). */
const schema = z
  .object({
    name: texto("Falta el nombre de la empresa", LARGOS.name),
    website: texto("Falta el sitio web", LARGOS.website).superRefine((v, ctx) => {
      const error = /^https?:\/\//i.test(v) ? errorDeSitio(v) : "El sitio no es una URL válida";
      if (error) ctx.addIssue({ code: "custom", message: error });
    }),
    red: z
      .string()
      .max(LARGOS.red)
      .refine(esRedValida, "La red social no es válida")
      .transform(normalizarRed)
      .optional(),
    vende: z.enum(VENDE, { error: "Falta qué venden" }),
    zona: z.enum(ZONAS, { error: "Falta en qué zona venden" }),
    provincia: z.enum(PROVINCIAS, { error: "Falta la provincia" }).optional(),
    facturacion: z.enum(FACTURACION, { error: "Falta la facturación aproximada" }),
    equipo: z.enum(EQUIPO, { error: "Falta el equipo comercial" }),
    cierre: z.enum(CIERRE, { error: "Falta cuánto tarda una venta" }),
    inversion: z.enum(INVERSION, { error: "Falta la inversión en marketing" }),
    rol: z.enum(ROLES, { error: "Falta tu rol" }),
    contact_name: texto("Falta tu nombre", LARGOS.contact_name),
    contact_email: texto("Falta tu email", LARGOS.contact_email).pipe(
      z.string().toLowerCase().email("El email no es válido"),
    ),
    whatsapp: z
      .string()
      .max(LARGOS.whatsapp, "El WhatsApp no es válido")
      .refine(esWhatsappValido, "El WhatsApp no es válido")
      .optional(),
    // Opcional. Acá solo se acota la forma; los vacíos, los repetidos y el
    // recorte a 3 los resuelve sanitizarCompetidores.
    competidores: z
      .array(z.string().max(LARGOS.competidor, "Ese competidor es demasiado largo"))
      .max(20, "Demasiados competidores")
      .optional(),
    captcha: z.string().max(2048).optional(),
    // El código del pago (lib/pagos): sin uno acreditado y sin usar no hay alta.
    codigo: z.uuid({ error: "Falta el pago de la auditoría" }),
  })
  .refine((d) => d.zona !== OTRA_PROVINCIA || d.provincia, { message: "Falta la provincia" });

const rechazo = (error: string, status: number) => NextResponse.json({ error }, { status });

/** El honeypot con cualquier contenido delata a un bot. Se chequea sobre el
 *  body crudo porque corre antes del zod. */
function esBot(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  const trampa = (body as Record<string, unknown>).company_website_url;
  return typeof trampa === "string" && trampa.trim().length > 0;
}

export async function POST(req: Request) {
  // 1. Origen, tamaño y parseo
  if (esDeOtroSitio(req)) return rechazo("Pedido no permitido", 403);
  const leido = await leerJsonConTope(req);
  if (!leido.ok) return rechazo(leido.error, leido.status);
  const body = leido.body;

  // 1.b Honeypot. Un humano no ve ni alcanza ese campo, así que si viene con
  //     algo es un bot: cortamos antes de validar y de tocar la base. Devolvemos
  //     un 200 que parece un éxito a propósito, para no enseñarle qué lo delató.
  if (esBot(body)) {
    console.warn("[diagnostics] honeypot activado: descartamos el envío", {
      ua: req.headers.get("user-agent"),
      at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }
  const data = parsed.data;
  const competidores = sanitizarCompetidores(data.competidores);

  // 1.c Anti-bot
  const captcha = await verificarCaptcha(data.captcha, ipDe(req));
  if (captcha === "rechazado") {
    return rechazo("No pudimos confirmar que seas una persona. Probá de nuevo.", 403);
  }
  if (captcha === "sin_respuesta") {
    return rechazo("No pudimos hacer la verificación de seguridad. Probá en un momento.", 503);
  }

  const supabase = createAdminClient();

  // 1.d El pago. Se toma antes de crear nada y, si el alta falla, se libera.
  const pago = await usarPago(supabase, data.codigo);
  if (!pago.ok) {
    if (pago.motivo === "usado") return rechazo("Este pago ya se usó para una auditoría.", 409);
    if (pago.motivo === "sin_pago") return rechazo("No encontramos el pago de esta auditoría.", 402);
    return rechazo("No pudimos procesar el envío. Probá en un momento.", 503);
  }

  const perfil: Perfil = {
    red: data.red || null,
    zona: data.zona === OTRA_PROVINCIA ? data.provincia! : data.zona,
    facturacion: data.facturacion,
    equipo: data.equipo,
    cierre: data.cierre,
    inversion: data.inversion,
  };

  // 2. Crear la empresa.
  const { data: company, error: companyError } = await supabase
    .from("companies")
    .insert({
      name: data.name,
      website: data.website,
      // El form ya no pide rubro: qué venden ocupa su lugar en la consola.
      industry: data.vende,
      province: provinciaDe(data.zona, data.provincia),
      perfil,
      contact_name: data.contact_name,
      contact_email: data.contact_email,
      contact_whatsapp: data.whatsapp?.trim() || null,
      contact_rol: data.rol,
      // null y no [] cuando no cargaron ninguno: acá "no los declararon" y "no
      // tiene" son lo mismo, y null es lo que ya devuelven las filas viejas.
      competidores: competidores.length > 0 ? competidores : null,
    })
    .select("id")
    .single();

  if (companyError) {
    await liberarPago(supabase, pago.id);
    return NextResponse.json({ error: "No se pudo crear la empresa" }, { status: 500 });
  }

  // 3. Crear el diagnóstico en pending
  const { data: diagnostic, error: diagError } = await supabase
    .from("diagnostics")
    .insert({ company_id: company.id, status: "pending", lead_status: "nuevo" })
    .select("id")
    .single();

  if (diagError) {
    // Sin esto la empresa queda huérfana y el pago, gastado en nada.
    const { error: borrarError } = await supabase.from("companies").delete().eq("id", company.id);
    if (borrarError) {
      console.error(`[diagnostics] empresa ${company.id} quedó sin diagnóstico:`, borrarError.message);
    }
    await liberarPago(supabase, pago.id);
    return NextResponse.json({ error: "No se pudo crear el diagnóstico" }, { status: 500 });
  }

  // El vínculo permite reintentar solo si falla y volver a entrar con el link.
  const { error: errorVinculo } = await supabase
    .from("pagos")
    .update({ diagnostic_id: diagnostic.id })
    .eq("id", pago.id);
  if (errorVinculo) console.error(`[pagos] ${pago.id} sin vincular a ${diagnostic.id}: ${errorVinculo.message}`);

  // 4. Token público para ver el informe sin login
  const { data: share } = await supabase
    .from("share_tokens")
    .insert({ diagnostic_id: diagnostic.id })
    .select("token")
    .single();

  // 5. Análisis en background: publicamos el evento y lo corre Inngest, fuera
  //    de este request y con reintentos (ver lib/inngest/functions.ts). El
  //    submit contesta al toque y la pantalla de analizando sigue el avance
  //    con /api/diagnostics/[id]/status, igual que antes.
  //    Si el evento no sale igual devolvemos 201: la empresa ya está creada y
  //    el pago usado. El diagnóstico queda en 'pending' y se avisa al equipo
  //    para que lo dispare desde la consola.
  const diagnosticId = diagnostic.id;
  try {
    await inngest.send(diagnosticRequested.create({ diagnosticId }));
  } catch (error) {
    console.error(
      `[diagnostics] no se pudo encolar el análisis de ${diagnosticId}: queda en pending`,
      error,
    );
    await avisarEquipo(
      `No arrancó la auditoría de ${data.name}`,
      ["El cliente pagó y completó los datos, pero el análisis no se pudo poner en marcha.", "Abrilo en la consola y volvé a lanzarlo."],
      `sin-arrancar-${diagnosticId}`,
      `/app/diagnosticos/${diagnosticId}`,
    ).catch((e) => console.error("[email] aviso:", e instanceof Error ? e.message : e));
  }

  return NextResponse.json(
    { diagnosticId: diagnostic.id, token: share?.token ?? null },
    { status: 201 }
  );
}