import "server-only";

import { cifrar, descifrar } from "@/lib/seguridad/cifrado";
import { createAdminClient } from "@/lib/supabase/admin";

/** De qué cuenta de Mercado Pago se cobra.
 *
 *  Manda la que se cargó en /app/configuracion (tabla `secretos`, cifrada). Si
 *  no hay ninguna, se usan MERCADOPAGO_ACCESS_TOKEN y MERCADOPAGO_WEBHOOK_SECRET,
 *  que eran el único camino antes. Las claves nunca salen del servidor: a la
 *  consola llega solo `cuenta` (de quién es). */

export const CLAVE_MP = "mercadopago";

export type CuentaMP = {
  id: number;
  nickname: string | null;
  email: string | null;
  /** "MLA" = Argentina. */
  site_id: string | null;
  /** Credenciales de prueba: no cobran de verdad. */
  prueba: boolean;
};

export type OrigenMP = "consola" | "entorno" | null;

export type CredencialesMP = {
  accessToken: string | null;
  webhookSecret: string | null;
  origen: OrigenMP;
  /** Solo de lo cargado en la consola: lo comprobado al guardar. */
  cuenta: CuentaMP | null;
  actualizado: { por: string | null; en: string | null } | null;
  /** Hay algo guardado que no se pudo descifrar (se rotó la service role key). */
  ilegible: boolean;
};

type Guardado = { accessToken: string; webhookSecret: string | null };

export async function credencialesMP(): Promise<CredencialesMP> {
  const entorno = {
    accessToken: process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() || null,
    webhookSecret: process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim() || null,
  };
  const deEntorno = (ilegible: boolean): CredencialesMP => ({
    ...entorno,
    origen: entorno.accessToken ? "entorno" : null,
    cuenta: null,
    actualizado: null,
    ilegible,
  });

  let fila: { valor: string; detalle: unknown; updated_by: string | null; updated_at: string | null } | null = null;
  try {
    const { data, error } = await createAdminClient()
      .from("secretos")
      .select("valor, detalle, updated_by, updated_at")
      .eq("clave", CLAVE_MP)
      .maybeSingle();
    // Sin la tabla (falta docs/migracion-lanzamiento.sql) se sigue con el entorno.
    if (!error) fila = data;
  } catch {
    fila = null;
  }
  if (!fila) return deEntorno(false);

  const guardado = leer(descifrar(fila.valor));
  if (!guardado) return deEntorno(true);
  return {
    accessToken: guardado.accessToken,
    webhookSecret: guardado.webhookSecret,
    origen: "consola",
    cuenta: (fila.detalle as CuentaMP | null) ?? null,
    actualizado: { por: fila.updated_by, en: fila.updated_at },
    ilegible: false,
  };
}

function leer(texto: string | null): Guardado | null {
  if (!texto) return null;
  try {
    const v = JSON.parse(texto) as Partial<Guardado>;
    return typeof v.accessToken === "string" && v.accessToken
      ? { accessToken: v.accessToken, webhookSecret: typeof v.webhookSecret === "string" ? v.webhookSecret : null }
      : null;
  } catch {
    return null;
  }
}

/** Guarda la cuenta (cifrada). Lo valida quien llama: acá ya llega comprobado. */
export async function guardarCredencialesMP(datos: Guardado, cuenta: CuentaMP, por: string): Promise<string | null> {
  const { error } = await createAdminClient()
    .from("secretos")
    .upsert({
      clave: CLAVE_MP,
      valor: cifrar(JSON.stringify(datos)),
      detalle: cuenta,
      updated_by: por,
      updated_at: new Date().toISOString(),
    });
  if (!error) return null;
  const faltaTabla = error.code === "PGRST205" || error.code === "42P01";
  return faltaTabla ? "Falta crear la tabla: correr docs/migracion-lanzamiento.sql en Supabase." : "No se pudo guardar la cuenta.";
}

export async function borrarCredencialesMP(): Promise<string | null> {
  const { error } = await createAdminClient().from("secretos").delete().eq("clave", CLAVE_MP);
  return error ? "No se pudo quitar la cuenta." : null;
}
