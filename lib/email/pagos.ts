import "server-only";

import { mailAvisoEquipo, mailPagoRecibido } from "./contenidos";
import { firmaGuardada, textosDe } from "./guardados";
import { configuracion, configuracionFaltante, mandar, RESPONDER_A, type ResultadoMail } from "./informeListo";

/** Los mails del cobro: el link al formulario y los avisos internos. */

/** Para quien cerró la página después de pagar. */
export async function enviarLinkFormulario(pago: {
  id: string;
  codigo: string;
  email: string;
  monto: number;
}): Promise<ResultadoMail> {
  const faltan = configuracionFaltante();
  if (faltan.length > 0) return { enviado: false, motivo: `Falta configurar ${faltan.join(", ")}` };
  const { appUrl } = configuracion();
  const r = await mandar(
    pago.email,
    mailPagoRecibido(
      { link: `${appUrl}/diagnostico?c=${pago.codigo}`, monto: pago.monto },
      { textos: await textosDe("pago"), firma: await firmaGuardada(), base: appUrl },
    ),
    `pago-recibido-${pago.id}`,
  );
  if (!r.enviado) console.error(`[email] pago ${pago.id}: ${r.motivo}`);
  return r;
}

/** Algo que tiene que resolver una persona de Qualita. Va a AVISOS_A. */
export async function avisarEquipo(
  asunto: string,
  parrafos: string[],
  clave: string,
  ruta?: string,
): Promise<ResultadoMail> {
  const faltan = configuracionFaltante();
  if (faltan.length > 0) {
    console.error(`[email] aviso sin enviar (falta ${faltan.join(", ")}): ${asunto}`);
    return { enviado: false, motivo: `Falta configurar ${faltan.join(", ")}` };
  }
  const r = await mandar(
    process.env.AVISOS_A?.trim() || RESPONDER_A,
    mailAvisoEquipo({ asunto, parrafos, link: ruta ? `${configuracion().appUrl}${ruta}` : undefined }),
    `aviso-${clave}`,
  );
  if (!r.enviado) console.error(`[email] aviso "${asunto}": ${r.motivo}`);
  return r;
}
