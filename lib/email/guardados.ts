import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  FIRMA_ORIGINAL,
  TEXTOS_ORIGINALES,
  validarFirma,
  validarTextos,
  type Firma,
  type TextosMail,
  type TipoEditable,
} from "./textos";

/** Lo que el equipo editó en /app/mails (tabla app_settings). Un mail no puede
 *  dejar de salir por esto: si la base falla o lo guardado no sirve, van los
 *  textos originales. */

export const CLAVE_TEXTOS: Record<TipoEditable, string> = { pago: "mail_pago", informe: "mail_informe" };
export const CLAVE_FIRMA = "mail_firma";

async function leer<T>(clave: string, validar: (x: unknown) => { ok: true; valor: T } | { ok: false; error: string }, original: T): Promise<T> {
  try {
    const { data, error } = await createAdminClient().from("app_settings").select("value").eq("key", clave).maybeSingle();
    if (error) throw new Error(error.message);
    // Vacío = se volvió al original.
    if (typeof data?.value !== "string" || !data.value) return original;
    const r = validar(JSON.parse(data.value));
    if (r.ok) return r.valor;
    throw new Error(r.error);
  } catch (e) {
    console.error(`[email] no se pudo usar ${clave}, va el original: ${e instanceof Error ? e.message : "error"}`);
    return original;
  }
}

export const textosDe = (tipo: TipoEditable): Promise<TextosMail> =>
  leer(CLAVE_TEXTOS[tipo], (x) => validarTextos(tipo, x), TEXTOS_ORIGINALES[tipo]);

export const firmaGuardada = (): Promise<Firma> => leer(CLAVE_FIRMA, validarFirma, FIRMA_ORIGINAL);
