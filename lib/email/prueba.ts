import "server-only";

import { EMPRESA_EJEMPLO, informeDeEjemplo } from "@/lib/diagnostico/ejemplo";
import { PRECIO_ARS } from "@/lib/pagos/precio";
import { armarEjemplo, avisoAuditoriaFallida, type DatosDeEjemplo, type TipoMail } from "./contenidos";
import { configuracion, configuracionFaltante, mandar, puntajeDe, type ResultadoMail } from "./informeListo";
import type { Firma, TextosMail } from "./textos";

/** Los mails del flujo con datos ficticios, para la solapa "Prueba de mails".
 *  Los links van al recorrido de ejemplo: no crean leads ni gastan nada. */

export function datosDeEjemplo(): DatosDeEjemplo {
  const { appUrl } = configuracion();
  const { score, informe } = informeDeEjemplo();
  const empresa = EMPRESA_EJEMPLO.name;
  return {
    pago: { link: `${appUrl}/diagnostico?c=ejemplo`, monto: PRECIO_ARS },
    informe: {
      contacto: "Laura Ejemplo",
      empresa,
      puntaje: puntajeDe(score),
      tesis: { titular: informe.results.tesis.titular, bajada: informe.results.tesis.bajada },
      link: `${appUrl}/d/ejemplo`,
    },
    aviso: {
      ...avisoAuditoriaFallida({ empresa, email: "laura@metalurgica-ejemplo.com.ar", motivo: "El sitio no respondió." }),
      link: `${appUrl}/app/diagnosticos`,
    },
  };
}

/** A diferencia del real, los fallos de red no se reintentan: vuelven como
 *  `enviado: false` para mostrarlos en pantalla. */
export async function enviarMailDePrueba(
  para: string,
  tipo: TipoMail,
  textos: Record<"pago" | "informe", TextosMail>,
  firma: Firma,
): Promise<ResultadoMail> {
  const faltan = configuracionFaltante();
  if (faltan.length > 0) return { enviado: false, motivo: `Falta configurar ${faltan.join(", ")}` };

  const mail = armarEjemplo(tipo, datosDeEjemplo(), { textos, firma, base: configuracion().appUrl });
  // Clave única por envío: con una fija, Resend descartaría las pruebas
  // repetidas durante 24 h y no se sabría si el envío anda.
  try {
    return await mandar(para, { ...mail, asunto: `[Prueba] ${mail.asunto}` }, `prueba-${crypto.randomUUID()}`);
  } catch (error) {
    return { enviado: false, motivo: error instanceof Error ? error.message : "Error de red" };
  }
}
