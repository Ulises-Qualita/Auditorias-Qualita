import "server-only";

import { esEquipo } from "@/lib/consola/sesion";
import { PRECIO_ARS, PRECIO_PRUEBA_ARS } from "@/lib/pagos/precio";
import { createAdminClient } from "@/lib/supabase/admin";

/** ¿Se puede comprar una auditoría? Lo decide el botón de /app/lanzamiento
 *  (clave `producto_publico` de app_settings).
 *
 *  Cerrado es el estado por defecto y el de cualquier duda: si la tabla no
 *  está o la base no contesta, no se vende. Con el producto cerrado la landing
 *  se ve y sus botones llevan a /pagar, que avisa que no abrimos y no deja
 *  comprar, salvo al equipo con sesión en la consola. Los informes ya
 *  enviados (/d/[token]) y los formularios ya pagados siguen andando. */

export const CLAVE_PUBLICO = "producto_publico";
/** "si" = el equipo compra a PRECIO_PRUEBA_ARS. */
export const CLAVE_PRUEBA = "compra_prueba";
/** Lo que se tildó a mano en la lista de lanzamiento (JSON con los ids). */
export const CLAVE_HECHOS = "lanzamiento_hechos";

type Ajuste = { value: string | null; por: string | null; en: string | null };

/** Un ajuste de app_settings. Ante cualquier error, como si no estuviera. */
async function leerAjuste(key: string): Promise<Ajuste> {
  try {
    const { data, error } = await createAdminClient()
      .from("app_settings")
      .select("value, updated_by, updated_at")
      .eq("key", key)
      .maybeSingle();
    if (error || !data) return { value: null, por: null, en: null };
    return { value: typeof data.value === "string" ? data.value : null, por: data.updated_by ?? null, en: data.updated_at ?? null };
  } catch {
    return { value: null, por: null, en: null };
  }
}

export type EstadoPublico = { abierto: boolean; por: string | null; en: string | null };

export async function estadoPublico(): Promise<EstadoPublico> {
  const { value, por, en } = await leerAjuste(CLAVE_PUBLICO);
  return { abierto: value === "abierto", por, en };
}

export type EstadoPrueba = { activa: boolean; por: string | null; en: string | null };

export async function estadoPrueba(): Promise<EstadoPrueba> {
  const { value, por, en } = await leerAjuste(CLAVE_PRUEBA);
  return { activa: value === "si", por, en };
}

/** Lo que paga quien está comprando: el precio de prueba solo con sesión del
 *  equipo y el ajuste prendido. Lo decide siempre el servidor. */
export async function precioDeCompra(): Promise<{ monto: number; prueba: boolean }> {
  if ((await estadoPrueba()).activa && (await esEquipo())) return { monto: PRECIO_PRUEBA_ARS, prueba: true };
  return { monto: PRECIO_ARS, prueba: false };
}

export const productoAbierto = async () => (await estadoPublico()).abierto;

/** Abierto para todos, o cerrado pero con sesión del equipo. */
export async function puedeComprar(): Promise<boolean> {
  return (await productoAbierto()) || (await esEquipo());
}

/** Los ids tildados a mano. Lo guardado no confiable se descarta. */
export async function hechosManuales(): Promise<string[]> {
  try {
    const { data } = await createAdminClient().from("app_settings").select("value").eq("key", CLAVE_HECHOS).maybeSingle();
    const lista: unknown = typeof data?.value === "string" ? JSON.parse(data.value) : data?.value;
    return Array.isArray(lista) ? lista.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
