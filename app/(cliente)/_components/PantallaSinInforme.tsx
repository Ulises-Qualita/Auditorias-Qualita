/** Estado terminal sin informe: la comparten `/d/[token]` (status 'failed' o
 *  results ilegible) y `/analizando/[id]` (el análisis falló, o el polling se
 *  agotó esperando). Mismo mensaje sobrio en los dos lados; el motivo técnico
 *  queda en la consola interna, no en la cara del cliente. */

import { TarjetaMensaje } from "./Compra";
import s from "./compra.module.css";
import { WHATSAPP_QUALITA } from "./contacto";
import m from "./marca.module.css";

type Props = {
  titulo?: string;
  children?: React.ReactNode;
  /** El CTA a Qualita no siempre corresponde: si el análisis sigue corriendo
   *  y solo está tardando, no hay nada que resolver con nosotros todavía. */
  conCta?: boolean;
};

export function PantallaSinInforme({
  titulo = "Tu informe va a demorar un poco más",
  children,
  conCta = true,
}: Props) {
  return (
    <TarjetaMensaje titulo={titulo}>
      <p style={{ fontSize: 17, maxWidth: 520 }}>
        {children ?? (
          <>
            Algo se cortó mientras analizábamos tu presencia digital y ya estamos en eso. No hace
            falta que pagues ni que cargues los datos de nuevo: te mandamos el informe por mail.
          </>
        )}
      </p>
      {conCta && (
        <a href={WHATSAPP_QUALITA} target="_blank" rel="noopener noreferrer" className={`${m.cta} ${s.ctaMedio}`}>
          Escribirnos por WhatsApp
        </a>
      )}
    </TarjetaMensaje>
  );
}
