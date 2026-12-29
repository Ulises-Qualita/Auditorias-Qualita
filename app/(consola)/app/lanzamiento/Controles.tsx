"use client";

import { useState, useTransition } from "react";

import { cambiarPublico, tildarManual } from "./actions";

/** Abrir o cerrar la venta. Pide confirmación: abrir hace que cualquiera
 *  pueda pagar, y cerrar corta la venta en el momento. */
export function BotonPublico({ abierto, bloqueado }: { abierto: boolean; bloqueado: boolean }) {
  const [pendiente, startTransition] = useTransition();
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function cambiar() {
    setError(null);
    startTransition(async () => {
      const res = await cambiarPublico(!abierto);
      setConfirmar(false);
      if (!res.ok) setError(res.error);
    });
  }

  const primario = "rounded-full px-5 py-2.5 text-[0.88rem] font-semibold whitespace-nowrap text-white transition disabled:cursor-not-allowed disabled:opacity-40";
  const secundario =
    "rounded-full border border-linea bg-white px-5 py-2.5 text-[0.88rem] font-semibold whitespace-nowrap text-navy transition hover:border-tinta2";

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      {confirmar ? (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <span className="text-[0.84rem] font-medium text-navy">
            {abierto ? "¿Cerrar la venta ahora?" : "¿Abrir la venta al público?"}
          </span>
          <button
            type="button"
            onClick={cambiar}
            disabled={pendiente}
            className={abierto ? `${primario} bg-warn` : primario}
            style={abierto ? undefined : { background: "var(--grad)" }}
          >
            {pendiente ? "Guardando…" : abierto ? "Sí, cerrar" : "Sí, abrir"}
          </button>
          <button type="button" onClick={() => setConfirmar(false)} className={secundario}>
            Cancelar
          </button>
        </div>
      ) : abierto ? (
        <button type="button" onClick={() => setConfirmar(true)} className={secundario}>
          Cerrar al público
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmar(true)}
          disabled={bloqueado}
          title={bloqueado ? "Primero hay que resolver lo que impide abrir" : undefined}
          className={primario}
          style={{ background: "var(--grad)" }}
        >
          Abrir al público
        </button>
      )}
      {error ? (
        <p role="alert" className="max-w-[320px] text-[0.78rem] font-medium text-warn sm:text-right">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TildeManual({ id, hecho }: { id: string; hecho: boolean }) {
  const [pendiente, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-[0.8rem] font-semibold text-navy">
      <input
        type="checkbox"
        checked={hecho}
        disabled={pendiente}
        onChange={(e) => {
          const valor = e.target.checked;
          setError(null);
          startTransition(async () => {
            const res = await tildarManual(id, valor);
            if (!res.ok) setError(res.error);
          });
        }}
        className="size-4 accent-[var(--magenta)]"
      />
      {hecho ? "Hecho" : "Marcar como hecho"}
      {error ? <span className="font-medium text-warn">{error}</span> : null}
    </label>
  );
}
