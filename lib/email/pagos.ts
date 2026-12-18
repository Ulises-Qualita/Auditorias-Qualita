import "server-only";

import { configuracion, configuracionFaltante, escapar, mandar, RESPONDER_A, type ResultadoMail } from "./informeListo";

/** Los mails del cobro: el link al formulario y los avisos internos. */

function armar(asunto: string, parrafos: string[], link?: { url: string; texto: string }) {
  const p = (html: string) => `<p style="margin:0 0 16px;">${html}</p>`;
  return {
    asunto,
    texto: [...parrafos, ...(link ? [link.url] : [])].join("\n\n"),
    html: `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapar(asunto)}</title></head>
<body style="margin:0;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#252851;">
<div style="max-width:560px;">
${parrafos.map((t) => p(escapar(t))).join("\n")}
${link ? p(`<a href="${escapar(link.url)}" style="color:#B50CC5;font-weight:bold;">${escapar(link.texto)}</a>`) : ""}
</div></body></html>`,
  };
}

/** Para quien cerró la página después de pagar. */
export async function enviarLinkFormulario(pago: { id: string; codigo: string; email: string }): Promise<ResultadoMail> {
  const faltan = configuracionFaltante();
  if (faltan.length > 0) return { enviado: false, motivo: `Falta configurar ${faltan.join(", ")}` };
  const r = await mandar(
    pago.email,
    armar(
      "Recibimos tu pago: completá los datos de tu auditoría",
      [
        "Hola, ¿cómo va?",
        "Recibimos tu pago. Para arrancar con la auditoría necesitamos unos datos de tu empresa; son dos pantallas cortas.",
        "Si ya los cargaste, no hace falta que hagas nada: te mandamos el informe por mail.",
        "El link es personal y sirve para una sola auditoría.",
      ],
      { url: `${configuracion().appUrl}/diagnostico?c=${pago.codigo}`, texto: "Completar los datos" },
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
    armar(`[Auditorías] ${asunto}`, parrafos, ruta ? { url: `${configuracion().appUrl}${ruta}`, texto: "Abrir en la consola" } : undefined),
    `aviso-${clave}`,
  );
  if (!r.enviado) console.error(`[email] aviso "${asunto}": ${r.motivo}`);
  return r;
}
