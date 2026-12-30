"use client";

import { useSyncExternalStore } from "react";

import { linkDePago } from "@/lib/pagos/pestania";

const sinCambios = () => () => {};

/** Para quien cerró la pestaña de Mercado Pago o no se le abrió. Desde otro
 *  dispositivo no hay link guardado y no se muestra. */
export function AbrirPago({ codigo }: { codigo: string }) {
  const url = useSyncExternalStore(sinCambios, () => linkDePago(codigo), () => null);
  if (!url) return null;
  return (
    <div className="mt-8">
      <p className="text-[0.9rem] text-white/70">¿No se abrió o la cerraste?</p>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex rounded-full bg-[image:var(--grad)] px-6 py-3 text-[0.92rem] font-bold text-white"
      >
        Abrir Mercado Pago
      </a>
    </div>
  );
}
