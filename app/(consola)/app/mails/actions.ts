"use server";

import { z } from "zod";

import { exigirEquipo } from "@/lib/consola/sesion";
import { EMPRESA_EJEMPLO, informeDeEjemplo } from "@/lib/diagnostico/ejemplo";
import { enviarMailDePrueba } from "@/lib/email/informeListo";

/** Manda el mail "tu diagnóstico está listo" de una auditoría ficticia a la
 *  dirección que se cargue. Solo el equipo: sin esto, cualquiera podría usar
 *  el dominio de Qualita para mandar mails a terceros. */

export type ResultadoPrueba = { ok: true; id: string | null } | { ok: false; error: string };

const emailSchema = z.string().trim().toLowerCase().email();

export async function enviarPrueba(email: unknown): Promise<ResultadoPrueba> {
  const para = emailSchema.safeParse(email);
  if (!para.success) return { ok: false, error: "El email no es válido." };

  await exigirEquipo();

  const { score } = informeDeEjemplo();
  const resultado = await enviarMailDePrueba(para.data, { empresa: EMPRESA_EJEMPLO.name, score });

  if (!resultado.enviado) {
    console.error("[mails] la prueba no salió:", resultado.motivo);
    return { ok: false, error: resultado.motivo };
  }
  return { ok: true, id: resultado.id };
}
