"use client";

import { useState, useTransition } from "react";

import { cambiarPrueba } from "./actions";

/** Prende o apaga la compra de prueba del equipo. */
export function BotonPrueba({ activa, precio }: { activa: boolean; precio: string }) {
  const [pendiente, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <button
        type="button"
        role="switch"
        aria-checked={activa}
        disabled={pendiente}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await cambiarPrueba(!activa);
            if (!res.ok) setError(res.error);
          });
        }}
        className={
          activa
            ? "rounded-full border border-linea bg-white px-5 py-2.5 text-[0.86rem] font-semibold whitespace-nowrap text-navy transition hover:border-tinta2 disabled:opacity-45"
            : "rounded-full px-5 py-2.5 text-[0.86rem] font-semibold whitespace-nowrap text-white transition disabled:opacity-45"
        }
        style={activa ? undefined : { background: "var(--grad)" }}
      >
        {pendiente ? "Guardando…" : activa ? "Apagar" : `Habilitar a ${precio}`}
      </button>
      {error ? (
        <p role="alert" className="text-[0.78rem] font-medium text-warn sm:text-right">
          {error}
        </p>
      ) : null}
    </div>
  );
}
