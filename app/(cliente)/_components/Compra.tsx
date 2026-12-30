import Image from "next/image";
import type { ReactNode } from "react";

import { Candado } from "../_landing/iconos";
import s from "./compra.module.css";
import m from "./marca.module.css";

/** Las piezas que repiten las pantallas de la compra. Traen su propio fondo
 *  oscuro porque dos de ellas también se ven en /d/…, con la barra clara. */

export function Marco({ children, costado }: { children: ReactNode; costado?: ReactNode }) {
  return (
    <div className={`${m.oscuro} ${s.marco}`}>
      <div className={s.fila}>
        {children}
        {costado}
      </div>
    </div>
  );
}

export function Titulo({ claro, magenta }: { claro: string; magenta: string }) {
  return (
    <h1 className={s.titulo}>
      <span>{claro}</span> <span>{magenta}</span>
    </h1>
  );
}

export function Costado({ titulo, nota, children }: { titulo: string; nota: string; children: ReactNode }) {
  return (
    <aside className={s.costado}>
      <Image src="/landing/q.png" alt="" width={815} height={806} sizes="190px" />
      <div className={s.panel}>
        <h2>{titulo}</h2>
        {children}
      </div>
      <div className={s.nota}>
        <Candado />
        <span>{nota}</span>
      </div>
    </aside>
  );
}

/** Una sola tarjeta con un mensaje: la espera del pago y los avisos. */
export function TarjetaMensaje({ titulo, girando = false, children }: { titulo: string; girando?: boolean; children: ReactNode }) {
  return (
    <Marco>
      <div className={`${s.tarjeta} ${s.centrada}`}>
        {girando && <div className={s.giro} aria-hidden="true" />}
        <h1 role={girando ? "status" : undefined} className={s.tituloSolo}>
          {titulo}
        </h1>
        {children}
      </div>
    </Marco>
  );
}
