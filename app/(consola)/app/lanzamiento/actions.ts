"use server";

import { revalidatePath } from "next/cache";

import { exigirEquipo } from "@/lib/consola/sesion";
import { bloqueantes, MANUALES } from "@/lib/lanzamiento/checklist";
import { CLAVE_HECHOS, CLAVE_PRUEBA, CLAVE_PUBLICO, hechosManuales } from "@/lib/lanzamiento/estado";
import { revisarLanzamiento } from "@/lib/lanzamiento/revisar";

/** Escrituras de Lanzamiento. Mismas reglas que Configuración: sesión
 *  revalidada acá, cliente de sesión (RLS activa) e input validado. */

export type Resultado = { ok: true } | { ok: false; error: string };

async function guardar(key: string, value: string): Promise<Resultado> {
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
  revalidatePath("/app/lanzamiento");
  revalidatePath("/");
  revalidatePath("/pagar");
  return { ok: true };
}

export async function cambiarPublico(abrir: unknown): Promise<Resultado> {
  if (typeof abrir !== "boolean") return { ok: false, error: "Pedido inválido." };
  await exigirEquipo();
  if (abrir) {
    // Se vuelve a comprobar acá: la pantalla pudo quedar abierta de antes.
    const faltan = bloqueantes((await revisarLanzamiento()).items);
    if (faltan.length > 0) {
      return { ok: false, error: `Todavía falta: ${faltan.map((i) => i.titulo).join(", ")}.` };
    }
  }
  return guardar(CLAVE_PUBLICO, abrir ? "abierto" : "cerrado");
}

/** La compra de prueba del equipo (precio en lib/pagos/precio.ts). */
export async function cambiarPrueba(activar: unknown): Promise<Resultado> {
  if (typeof activar !== "boolean") return { ok: false, error: "Pedido inválido." };
  return guardar(CLAVE_PRUEBA, activar ? "si" : "no");
}

export async function tildarManual(id: unknown, hecho: unknown): Promise<Resultado> {
  if (typeof id !== "string" || typeof hecho !== "boolean" || !MANUALES.some((m) => m.id === id)) {
    return { ok: false, error: "Pedido inválido." };
  }
  await exigirEquipo();
  const actuales = new Set(await hechosManuales());
  if (hecho) actuales.add(id);
  else actuales.delete(id);
  return guardar(CLAVE_HECHOS, JSON.stringify([...actuales].filter((x) => MANUALES.some((m) => m.id === x))));
}
