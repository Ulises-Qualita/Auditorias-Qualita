import "server-only";
import { createHmac } from "node:crypto";

import type { createAdminClient } from "@/lib/supabase/admin";

/** Los controles de los pedidos públicos (la compra y el formulario). Corren
 *  ANTES de escribir en la base. */

/** Un formulario completo pesa menos de 2 KB. */
const MAX_BYTES = 10_000;

const entero = (valor: string | undefined, porDefecto: number) => {
  const n = Number(valor);
  return valor?.trim() && Number.isInteger(n) && n >= 0 ? n : porDefecto;
};

/** Lee el JSON cortando apenas se pasa del tope: no confía en content-length. */
export async function leerJsonConTope(
  req: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; status: 400 | 413; error: string }> {
  const lector = req.body?.getReader();
  const partes: Uint8Array[] = [];
  let leidos = 0;
  try {
    while (lector) {
      const { done, value } = await lector.read();
      if (done) break;
      leidos += value.byteLength;
      if (leidos > MAX_BYTES) {
        await lector.cancel().catch(() => {});
        return { ok: false, status: 413, error: "El formulario es demasiado largo" };
      }
      partes.push(value);
    }
    return { ok: true, body: JSON.parse(Buffer.concat(partes).toString("utf8")) };
  } catch {
    return { ok: false, status: 400, error: "Body inválido" };
  }
}

/** ¿El pedido sale de otra web? Los navegadores siempre mandan `Origin` en un
 *  POST; si no viene, no es un navegador y lo frenan los otros controles. */
export function esDeOtroSitio(req: Request): boolean {
  const origen = req.headers.get("origin");
  if (!origen) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  try {
    return new URL(origen).host !== host;
  } catch {
    return true;
  }
}

export function ipDe(req: Request): string | null {
  return (
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    null
  );
}

/** Identifica a quien envía sin guardar su IP. En IPv6 cuenta la red (/64):
 *  una sola conexión tiene millones de direcciones para ir rotando. */
export function huellaDe(ip: string | null): string {
  const red = ip?.includes(":") && !ip.includes(".") ? redIpv6(ip) : (ip ?? "sin-ip");
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").update(`form:${red}`).digest("hex");
}

function redIpv6(ip: string): string {
  const [izq, der = ""] = ip.toLowerCase().split("::");
  const a = izq ? izq.split(":") : [];
  const b = der ? der.split(":") : [];
  const grupos = ip.includes("::") ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b] : a;
  return grupos.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

/** Cloudflare Turnstile. APAGADO por decisión de Qualita (2026-12-17): se
 *  enciende cargando sus dos claves. Con `TURNSTILE_SECRET_KEY` puesta, si Cloudflare no contesta NO se deja
 *  pasar: la persona puede reintentar. */
export async function verificarCaptcha(
  token: string | undefined,
  ip: string | null,
): Promise<"ok" | "rechazado" | "sin_respuesta"> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return "ok";
  if (!token) return "rechazado";
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    const cuerpo = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (cuerpo.success === true) return "ok";
    const codigos = cuerpo["error-codes"] ?? [];
    console.warn("[form] captcha rechazado:", codigos.join(", "));
    // Clave mal puesta o falla de Cloudflare: no es culpa de quien completa.
    return codigos.some((c) => /secret|internal-error/.test(c)) ? "sin_respuesta" : "rechazado";
  } catch (error) {
    console.error("[form] Cloudflare no contestó:", error instanceof Error ? error.name : "error");
    return "sin_respuesta";
  }
}

/** Tope de compras que una misma conexión puede empezar por hora, para que
 *  nadie llene la base ni la cuenta de Mercado Pago de cobros vacíos. Se mueve
 *  con PAGOS_MAX_HORA. El formulario no lleva tope: ya está pago. */
export async function permisoEnvio(
  supabase: ReturnType<typeof createAdminClient>,
  huella: string,
): Promise<"ok" | "ip" | "error"> {
  const { data, error } = await supabase.rpc("registrar_intento_form", {
    p_huella: huella,
    p_max_hora: entero(process.env.PAGOS_MAX_HORA, 10),
    // La función también sabe cortar por día; con el pago adelante, no se usa.
    p_max_dia: 1_000_000,
  });
  if (error) {
    console.error(`[form] no se pudo controlar el tope (¿falta docs/migracion-formulario.sql?): ${error.message}`);
    return "error";
  }
  return data === "ok" || data === "ip" ? data : "error";
}
