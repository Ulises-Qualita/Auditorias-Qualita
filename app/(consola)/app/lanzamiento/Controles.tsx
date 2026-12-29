"use client";

import { useState, useTransition } from "react";

import { cambiarPrueba, cambiarPublico, tildarManual } from "./actions";

/** Abrir o cerrar la venta. Pide confirmación: abrir hace que cualquiera
 *  pueda pagar, y cerrar corta la venta en el momento. */
export function BotonPublico({ abierto, faltan }: { abierto: boolean; faltan: string[] }) {
  const [pendiente, startTransition] = useTransition();
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bloqueado = !abierto && faltan.length > 0;

  function cambiar() {
    setError(null);
    startTransition(async () => {
      const res = await cambiarPublico(!abierto);
      setConfirmar(false);
      if (!res.ok) setError(res.error);
    });
  }

  return (
    <div className="flex max-w-[300px] flex-col items-start gap-2 sm:items-end">
      {confirmar ? (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <span className="text-[0.82rem] text-tinta">
            {abierto ? "¿Cerrar la venta ahora?" : "¿Abrir la venta al público?"}
          </span>
          <button
            type="button"
            onClick={cambiar}
            disabled={pendiente}
            className={`rounded-full px-4 py-2 text-[0.84rem] font-semibold text-white disabled:opacity-45 ${abierto ? "bg-warn" : ""}`}
            style={abierto ? undefined : { background: "var(--grad)" }}
          >
            {pendiente ? "Guardando…" : abierto ? "Sí, cerrar" : "Sí, abrir"}
          </button>
          <button
            type="button"
            onClick={() => setConfirmar(false)}
            className="rounded-full border border-linea bg-white px-4 py-2 text-[0.84rem] font-semibold text-navy"
          >
            Cancelar
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmar(true)}
          disabled={bloqueado}
          className={
            abierto
              ? "rounded-full border border-linea bg-white px-5 py-2.5 text-[0.88rem] font-semibold text-navy transition hover:border-tinta2"
              : "rounded-full px-5 py-2.5 text-[0.88rem] font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-45"
          }
          style={abierto ? undefined : { background: "var(--grad)" }}
        >
          {abierto ? "Cerrar al público" : "Abrir al público"}
        </button>
      )}
      {bloqueado ? (
        <p className="text-[0.76rem] text-tinta2 sm:text-right">Se habilita cuando no quede nada marcado “Impide abrir”.</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-[0.78rem] font-medium text-warn sm:text-right">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Prende o apaga la compra de prueba del equipo. */
export function BotonPrueba({ activa, precio }: { activa: boolean; precio: string }) {
  const [pendiente, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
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
            ? "rounded-full border border-linea bg-white px-5 py-2.5 text-[0.88rem] font-semibold text-navy transition hover:border-tinta2 disabled:opacity-45"
            : "rounded-full px-5 py-2.5 text-[0.88rem] font-semibold text-white transition disabled:opacity-45"
        }
        style={activa ? undefined : { background: "var(--grad)" }}
      >
        {pendiente ? "Guardando…" : activa ? "Apagar compra de prueba" : `Habilitar compra de prueba a ${precio}`}
      </button>
      {error ? (
        <p role="alert" className="text-[0.78rem] font-medium text-warn sm:text-right">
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
    <label className="inline-flex cursor-pointer items-center gap-2 text-[0.8rem] font-medium text-navy">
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
      Hecho
      {error ? <span className="text-warn">{error}</span> : null}
    </label>
  );
}
