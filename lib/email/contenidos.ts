import { textoPrecio } from "@/lib/pagos/precio";
import { armarMail, type Mail, type Puntaje } from "./plantilla";
import { completar, type Firma, type TextosMail } from "./textos";

/** Arma cada mail del flujo con sus datos y los textos vigentes. Lo usan el
 *  envío real, la prueba y la vista previa del editor (que corre en el
 *  browser: acá no puede entrar nada de servidor). */

export type Edicion = { textos: TextosMail; firma: Firma; base: string };

export type DatosPago = { link: string; monto: number };

export type DatosInforme = {
  contacto: string | null;
  empresa: string;
  puntaje: Puntaje | null;
  tesis: { titular: string; bajada: string } | null;
  link: string;
};

export type DatosAviso = { asunto: string; parrafos: string[]; link?: string };

function conTextos({ textos, firma, base }: Edicion, valores: Record<string, string | null>, link: string) {
  const c = (t: string) => completar(t, valores);
  return {
    asunto: c(textos.asunto),
    titulo: c(textos.titulo),
    antes: c(textos.antes),
    boton: { url: link, texto: c(textos.boton) },
    despues: c(textos.despues),
    firma,
    base,
  };
}

/** 1. Se acreditó el pago. Le sirve sobre todo a quien cerró la página. */
export function mailPagoRecibido({ link, monto }: DatosPago, edicion: Edicion): Mail {
  return armarMail(conTextos(edicion, { monto: textoPrecio(Number(monto)) }, link));
}

/** 2. El informe está listo. */
export function mailInformeListo({ contacto, empresa, puntaje, tesis, link }: DatosInforme, edicion: Edicion): Mail {
  return armarMail({
    ...conTextos(edicion, { nombre: contacto?.trim().split(/\s+/)[0] ?? null, empresa }, link),
    puntaje,
    destacado: tesis ? { titulo: tesis.titular, texto: tesis.bajada } : null,
  });
}

/** 3. Algo que tiene que resolver una persona de Qualita. No se edita: el
 *  texto cambia según lo que haya pasado. */
export function mailAvisoEquipo({ asunto, parrafos, link }: DatosAviso): Mail {
  return armarMail({
    asunto: `[Auditorías] ${asunto}`,
    titulo: asunto,
    antes: parrafos.join("\n\n"),
    boton: link ? { url: link, texto: "Abrir en la consola" } : undefined,
    firma: null,
    base: "",
  });
}

export function avisoAuditoriaFallida({ empresa, email, motivo }: { empresa: string; email: string; motivo: string }) {
  return {
    asunto: `Falló la auditoría de ${empresa}`,
    parrafos: [
      `Es una auditoría paga de ${email}. Ya la reintentamos y volvió a fallar.`,
      `Motivo: ${motivo}`,
      "Desde la consola la podés relanzar. Si no se puede resolver, la devolución se hace en Mercado Pago.",
    ],
  };
}

export const TIPOS_MAIL = ["pago", "informe", "aviso"] as const;
export type TipoMail = (typeof TIPOS_MAIL)[number];

/** Los datos ficticios de la prueba (los arma prueba.ts). */
export type DatosDeEjemplo = { pago: DatosPago; informe: DatosInforme; aviso: DatosAviso };

export function armarEjemplo(
  tipo: TipoMail,
  datos: DatosDeEjemplo,
  { textos, firma, base }: { textos: Record<"pago" | "informe", TextosMail>; firma: Firma; base: string },
): Mail {
  if (tipo === "pago") return mailPagoRecibido(datos.pago, { textos: textos.pago, firma, base });
  if (tipo === "informe") return mailInformeListo(datos.informe, { textos: textos.informe, firma, base });
  return mailAvisoEquipo(datos.aviso);
}
