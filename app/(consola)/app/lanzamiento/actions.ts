"use server";

import { guardarAjuste, type Resultado } from "@/lib/consola/ajustes";
import { exigirEquipo } from "@/lib/consola/sesion";
import { bloqueantes, MANUALES } from "@/lib/lanzamiento/checklist";
import { CLAVE_HECHOS, CLAVE_PUBLICO, hechosManuales } from "@/lib/lanzamiento/estado";
import { revisarLanzamiento } from "@/lib/lanzamiento/revisar";

/** Escrituras de Lanzamiento. Mismas reglas que el resto de la consola:
 *  sesión revalidada acá, cliente de sesión (RLS activa) e input validado. */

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
  return guardarAjuste(CLAVE_PUBLICO, abrir ? "abierto" : "cerrado", ["/app/lanzamiento", "/", "/pagar"]);
}

export async function tildarManual(id: unknown, hecho: unknown): Promise<Resultado> {
  if (typeof id !== "string" || typeof hecho !== "boolean" || !MANUALES.some((m) => m.id === id)) {
    return { ok: false, error: "Pedido inválido." };
  }
  await exigirEquipo();
  const actuales = new Set(await hechosManuales());
  if (hecho) actuales.add(id);
  else actuales.delete(id);
  return guardarAjuste(
    CLAVE_HECHOS,
    JSON.stringify([...actuales].filter((x) => MANUALES.some((m) => m.id === x))),
    ["/app/lanzamiento"],
  );
}
