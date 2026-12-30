import type { ReactNode } from "react";

import { TITULAR, VIGENTE_DESDE } from "@/lib/legal/titular";
import { Titulo } from "./Compra";
import s from "./legal.module.css";

/** El marco de /terminos y /privacidad. */
export function Legal({ claro, magenta, children }: { claro: string; magenta: string; children: ReactNode }) {
  return (
    <article className={s.legal}>
      <Titulo claro={claro} magenta={magenta} />
      <p className={s.fecha}>Vigente desde el {VIGENTE_DESDE}</p>
      {children}
    </article>
  );
}

export function Identidad() {
  return (
    <ul>
      <li>
        <b>Nombre comercial:</b> {TITULAR.nombre}
      </li>
      {TITULAR.razonSocial && (
        <li>
          <b>Razón social:</b> {TITULAR.razonSocial}
        </li>
      )}
      {TITULAR.cuit && (
        <li>
          <b>CUIT:</b> {TITULAR.cuit}
        </li>
      )}
      <li>
        <b>Domicilio:</b> {TITULAR.domicilio ?? TITULAR.ciudad}
      </li>
      <li>
        <b>Contacto:</b> <Correo />
      </li>
    </ul>
  );
}

export function Correo() {
  return <a href={`mailto:${TITULAR.email}`}>{TITULAR.email}</a>;
}
