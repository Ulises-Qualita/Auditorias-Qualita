"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { WHATSAPP_QUALITA } from "./contacto";

/** Mientras esté en false, los CTA de la landing abren un aviso en vez de ir a
 *  /pagar. Para volver a vender, pasarlo a true. /pagar sigue andando si se
 *  entra directo (lo usa el equipo para probar). */
const AUDITORIAS_DISPONIBLES = false;

/** CTA "Pedir mi auditoría" de la landing.
 *
 *  `<dialog>` nativo con showModal(), como `EliminarFila` de la consola: va al
 *  top layer, atrapa el foco y cierra con Escape sin código extra. */
export function CtaAuditoria({ className, children }: { className: string; children: ReactNode }) {
  const dialogo = useRef<HTMLDialogElement>(null);

  if (AUDITORIAS_DISPONIBLES) {
    return (
      <Link href="/pagar" className={className}>
        {children}
      </Link>
    );
  }

  return (
    <>
      <button type="button" onClick={() => dialogo.current?.showModal()} className={className}>
        {children}
      </button>

      <dialog
        ref={dialogo}
        aria-labelledby="auditorias-no-disponibles"
        onClick={(e) => {
          // Click en el backdrop (fuera de la tarjeta) cierra.
          if (e.target === e.currentTarget) dialogo.current?.close();
        }}
        className="m-auto w-[min(92vw,440px)] rounded-card border border-linea bg-card p-0 text-left text-tinta shadow-qualita backdrop:bg-navy/75 backdrop:backdrop-blur-sm"
      >
        <div className="p-6">
          <h2
            id="auditorias-no-disponibles"
            className="font-display text-[1.1rem] font-semibold text-navy"
          >
            Estamos preparando las auditorías
          </h2>
          <p className="mt-2 text-[0.92rem]">
            En este momento estamos trabajando en las auditorías y todavía no están disponibles.
            Si querés que te avisemos cuando abran, o tenés una consulta, escribinos.
          </p>

          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => dialogo.current?.close()}
              autoFocus
              className="rounded-full border border-linea bg-white px-4 py-2.5 text-[0.86rem] font-semibold text-navy transition hover:border-tinta2"
            >
              Cerrar
            </button>
            <a
              href={WHATSAPP_QUALITA}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-[image:var(--grad)] px-4 py-2.5 text-[0.86rem] font-semibold text-white"
            >
              Escribinos por WhatsApp
            </a>
          </div>
        </div>
      </dialog>
    </>
  );
}
