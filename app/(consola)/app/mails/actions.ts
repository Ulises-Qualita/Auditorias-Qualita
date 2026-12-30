"use server";

import { z } from "zod";

import { guardarAjuste, type Resultado } from "@/lib/consola/ajustes";
import { exigirEquipo } from "@/lib/consola/sesion";
import { TIPOS_MAIL } from "@/lib/email/contenidos";
import { CLAVE_FIRMA, CLAVE_TEXTOS } from "@/lib/email/guardados";
import { enviarMailDePrueba } from "@/lib/email/prueba";
import { TEXTOS_ORIGINALES, TIPOS_EDITABLES, validarFirma, validarTextos } from "@/lib/email/textos";

/** Solo el equipo: sin esto, cualquiera podría usar el dominio de Qualita para
 *  mandar mails a terceros, o cambiar lo que reciben los clientes. */

export type ResultadoPrueba = { ok: true; id: string | null } | { ok: false; error: string };

const RUTA = "/app/mails";
const emailSchema = z.string().trim().toLowerCase().email();
const tipoSchema = z.enum(TIPOS_MAIL);
const editableSchema = z.enum(TIPOS_EDITABLES);

/** Manda un mail del flujo, con datos ficticios y los textos que se están
 *  viendo en pantalla, aunque no estén guardados. */
export async function enviarPrueba(
  email: unknown,
  tipo: unknown,
  borrador: { textos: unknown; firma: unknown },
): Promise<ResultadoPrueba> {
  const para = emailSchema.safeParse(email);
  if (!para.success) return { ok: false, error: "El email no es válido." };
  const cual = tipoSchema.safeParse(tipo);
  if (!cual.success) return { ok: false, error: "Ese mail no existe." };

  await exigirEquipo();

  const firma = validarFirma(borrador?.firma);
  if (!firma.ok) return firma;
  const textos = { ...TEXTOS_ORIGINALES };
  if (cual.data !== "aviso") {
    const r = validarTextos(cual.data, borrador?.textos);
    if (!r.ok) return r;
    textos[cual.data] = r.valor;
  }

  const resultado = await enviarMailDePrueba(para.data, cual.data, textos, firma.valor);

  if (!resultado.enviado) {
    console.error(`[mails] la prueba de "${cual.data}" no salió:`, resultado.motivo);
    return { ok: false, error: resultado.motivo };
  }
  return { ok: true, id: resultado.id };
}

/** Desde acá, los clientes reciben el mail con estos textos. */
export async function guardarTextos(tipo: unknown, textos: unknown): Promise<Resultado> {
  const cual = editableSchema.safeParse(tipo);
  if (!cual.success) return { ok: false, error: "Ese mail no se puede editar." };
  const r = validarTextos(cual.data, textos);
  if (!r.ok) return r;
  return guardarAjuste(CLAVE_TEXTOS[cual.data], JSON.stringify(r.valor), [RUTA]);
}

export async function guardarFirma(firma: unknown): Promise<Resultado> {
  const r = validarFirma(firma);
  if (!r.ok) return r;
  return guardarAjuste(CLAVE_FIRMA, JSON.stringify(r.valor), [RUTA]);
}
