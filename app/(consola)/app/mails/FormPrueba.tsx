"use client";

import { useState, useTransition } from "react";

import { enviarPrueba } from "./actions";

export function FormPrueba({ sugerido, deshabilitado }: { sugerido: string; deshabilitado: boolean }) {
  const [email, setEmail] = useState(sugerido);
  const [pendiente, startTransition] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    setAviso(null);
    setError(null);
    const para = email.trim();
    startTransition(async () => {
      const res = await enviarPrueba(para);
      if (res.ok) {
        setAviso(
          `Enviado a ${para}${res.id ? ` (id ${res.id})` : ""}. Si no aparece en unos minutos, revisá Spam y Promociones.`,
        );
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <form onSubmit={enviar}>
      <label htmlFor="email-prueba" className="mb-1.5 block text-[0.8rem] font-semibold text-navy">
        Email de destino
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id="email-prueba"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={deshabilitado || pendiente}
          className="min-w-0 flex-1 rounded-campo border border-linea bg-white px-3 py-2.5 text-[0.9rem] text-navy outline-none focus-visible:border-navy focus-visible:ring-2 focus-visible:ring-magenta/30 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={deshabilitado || pendiente || !email.trim()}
          className="rounded-full px-5 py-2.5 text-[0.88rem] font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-45"
          style={{ background: "var(--grad)" }}
        >
          {pendiente ? "Enviando…" : "Enviar prueba"}
        </button>
      </div>

      {deshabilitado ? (
        <p className="mt-3 text-[0.8rem] text-tinta2">
          Falta configuración para enviar: mirá el panel de abajo.
        </p>
      ) : null}

      {aviso ? (
        <p className="mt-4 rounded-campo border border-ok/25 bg-okbg px-3 py-2 text-[0.8rem] font-medium text-ok">
          {aviso}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-campo border border-warn/25 bg-warnbg px-3 py-2 text-[0.8rem] font-medium text-warn"
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}
