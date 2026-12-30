"use client";

import { useSyncExternalStore } from "react";

import { linkDePago } from "@/lib/pagos/pestania";
import s from "../../_components/compra.module.css";
import m from "../../_components/marca.module.css";

const sinCambios = () => () => {};

/** Para quien cerró la pestaña de Mercado Pago o no se le abrió. Desde otro
 *  dispositivo no hay link guardado y no se muestra. */
export function AbrirPago({ codigo }: { codigo: string }) {
  const url = useSyncExternalStore(sinCambios, () => linkDePago(codigo), () => null);
  if (!url) return null;
  return (
    <>
      <span>¿No se abrió o la cerraste?</span>
      <a href={url} target="_blank" rel="noopener noreferrer" className={`${m.cta} ${s.ctaMedio}`}>
        Abrir Mercado Pago
      </a>
    </>
  );
}
