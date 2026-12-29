import "server-only";

import { revalidatePath } from "next/cache";

import { exigirEquipo } from "./sesion";

/** Guardar un ajuste de app_settings desde una server action de la consola:
 *  sesión del equipo revalidada acá y cliente de sesión (RLS activa). */

export type Resultado = { ok: true } | { ok: false; error: string };

export async function guardarAjuste(key: string, value: string, rutas: string[]): Promise<Resultado> {
  const { supabase, email } = await exigirEquipo();
  const { data, error } = await supabase
    .from("app_settings")
    .upsert({ key, value, updated_by: email, updated_at: new Date().toISOString() })
    .select("key")
    .maybeSingle();
  if (error || !data) {
    const faltaTabla = error?.code === "PGRST205" || error?.code === "42P01";
    return {
      ok: false,
      error: faltaTabla ? "Falta crear la tabla: correr docs/migracion-lanzamiento.sql en Supabase." : "No se pudo guardar.",
    };
  }
  for (const ruta of rutas) revalidatePath(ruta);
  return { ok: true };
}
