import type { Firma } from "./textos";

/** El diseño de todos los mails, en un solo lugar.
 *
 *  La primera versión del mail del informe tenía header navy con logo, banda de
 *  puntaje y botón con gradiente, y Gmail la clasificó en Promociones. Por eso
 *  acá la marca es liviana: una línea de color, un título, un botón y la firma.
 *  Las únicas imágenes son las de la firma, chicas y al pie; sin bandas de
 *  fondo ni preheader oculto. Antes de sumar algo, probarlo en /app/mails. */

export type Mail = { asunto: string; html: string; texto: string };

export type Puntaje = { valor: number; nivel: string; color: string };

export type ContenidoMail = {
  asunto: string;
  titulo: string;
  /** Con el formato de textos.ts, ya sin variables. */
  antes: string;
  /** El puntaje del informe, en grande. */
  puntaje?: Puntaje | null;
  /** El hallazgo principal, tal como sale en la portada del informe. */
  destacado?: { titulo: string; texto: string } | null;
  boton?: { url: string; texto: string };
  despues?: string;
  /** null = aviso interno, sin firma. */
  firma: Firma | null;
  /** De dónde salen las imágenes de la firma (APP_URL). */
  base: string;
};

const NAVY = "#252851";
const MAGENTA = "#B50CC5";
const TINTA = "#6b6d86";
const LINEA = "#eaeaf2";
const TITULOS = "Unbounded,Arial,Helvetica,sans-serif";
const CUERPO = "'DM Sans',Arial,Helvetica,sans-serif";
const PIE_INTERNO = "Aviso automático de la plataforma de auditorías.";
const REDES = [
  ["instagram", "Instagram"],
  ["linkedin", "LinkedIn"],
  ["youtube", "YouTube"],
] as const;

export function armarMail(c: ContenidoMail): Mail {
  return { asunto: c.asunto, html: armarHtml(c), texto: armarTexto(c) };
}

const sinProtocolo = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

function armarTexto(c: ContenidoMail): string {
  const plano = (t = "") => t.replace(/\*\*(.+?)\*\*/g, "$1");
  return [
    c.titulo,
    plano(c.antes),
    c.puntaje && `Puntaje: ${c.puntaje.valor} de 100 (${c.puntaje.nivel})`,
    c.destacado && `${c.destacado.titulo}\n${c.destacado.texto}`,
    c.boton && `${c.boton.texto}:\n${c.boton.url}`,
    plano(c.despues),
    c.firma
      ? [
          [c.firma.nombre, c.firma.detalle].filter(Boolean).join(" | "),
          c.firma.email,
          c.firma.web && sinProtocolo(c.firma.web),
        ]
          .filter(Boolean)
          .join("\n")
      : PIE_INTERNO,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Párrafos, listas numeradas y negritas. Primero se escapa todo. */
function bloques(texto = ""): string {
  const linea = (t: string) => escapar(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  return texto
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      const lineas = b.split("\n").map((l) => l.trim());
      return lineas.every((l) => /^\d+\.\s/.test(l))
        ? `<ol style="margin:0 0 24px;padding:0 0 0 22px;">${lineas
            .map((l) => `<li style="margin:0 0 10px;padding-left:4px;">${linea(l.replace(/^\d+\.\s+/, ""))}</li>`)
            .join("")}</ol>`
        : `<p style="margin:0 0 16px;">${lineas.map(linea).join("<br>")}</p>`;
    })
    .join("\n");
}

/** Las medidas van también como atributos: Outlook ignora las del estilo. */
function armarFirma(f: Firma, base: string): string {
  const e = escapar;
  const imagen = (archivo: string, alt: string, lado: number) =>
    `<img src="${e(base)}/mail/${archivo}.png" alt="${alt}" width="${lado}" height="${lado}" style="display:block;border:0;width:${lado}px;height:${lado}px;">`;
  const redes = REDES.filter(([red]) => f[red])
    .map(([red, alt]) => `<td style="padding:0 10px 0 0;"><a href="${e(f[red])}">${imagen(red, alt, 22)}</a></td>`)
    .join("");
  const filas = [
    `<strong style="font-size:17px;color:${NAVY};">${e(f.nombre)}</strong>${
      f.detalle ? `<span style="color:#c9cad8;"> &nbsp;|&nbsp; </span><span style="color:${TINTA};">${e(f.detalle)}</span>` : ""
    }`,
    f.email && `<a href="mailto:${e(f.email)}" style="color:${NAVY};text-decoration:none;">${e(f.email)}</a>`,
    f.web && `<a href="${e(f.web)}" style="color:${MAGENTA};">${e(sinProtocolo(f.web))}</a>`,
  ].filter(Boolean);

  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle" style="padding:0 20px 0 0;">${imagen("isotipo", "", 72)}</td>
<td valign="middle" style="font-family:${CUERPO};font-size:15px;line-height:1.7;color:${NAVY};">${filas.join("<br>")}${
    redes ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 0;"><tr>${redes}</tr></table>` : ""
  }</td>
</tr></table>`;
}

function armarHtml(c: ContenidoMail): string {
  const e = escapar;

  const puntaje = c.puntaje
    ? `<p style="margin:24px 0 16px;"><span style="font-family:${TITULOS};font-size:40px;line-height:1;font-weight:bold;color:${NAVY};">${c.puntaje.valor}</span><span style="color:${TINTA};"> de 100</span> &nbsp;<strong style="color:${c.puntaje.color};">${e(c.puntaje.nivel)}</strong></p>`
    : "";

  const destacado = c.destacado
    ? `<div style="margin:0 0 24px;padding:2px 0 2px 16px;border-left:3px solid #FE6F61;"><strong style="font-size:17px;">${e(c.destacado.titulo)}</strong><br>${e(c.destacado.texto)}</div>`
    : "";

  // El color va también en la celda: Outlook ignora el relleno del link.
  const boton = c.boton
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 28px;"><tr><td bgcolor="${MAGENTA}" style="border-radius:24px;background:${MAGENTA};"><a href="${e(c.boton.url)}" style="display:inline-block;padding:13px 26px;font-family:${CUERPO};font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">${e(c.boton.texto)}</a></td></tr></table>`
    : "";

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(c.asunto)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="max-width:560px;margin:0 auto;padding:32px 20px;font-family:${CUERPO};font-size:16px;line-height:1.6;color:${NAVY};">
<div style="width:48px;height:4px;margin:0 0 24px;background:${MAGENTA};background:linear-gradient(100deg,#FE6F61,#B50CC5);"></div>
<h1 style="margin:0 0 20px;font-family:${TITULOS};font-size:24px;line-height:1.3;font-weight:bold;color:${NAVY};">${e(c.titulo)}</h1>
${bloques(c.antes)}
${puntaje}
${destacado}
${boton}
${bloques(c.despues)}
<div style="margin:28px 0 0;padding:24px 0 0;border-top:1px solid ${LINEA};font-size:14px;color:${TINTA};">${c.firma ? armarFirma(c.firma, c.base) : PIE_INTERNO}</div>
</div>
</body>
</html>`;
}

export function escapar(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
