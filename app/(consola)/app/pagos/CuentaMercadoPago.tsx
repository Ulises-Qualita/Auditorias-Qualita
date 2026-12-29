"use client";

import { useState, useTransition } from "react";

import { guardarCuentaMP, quitarCuentaMP } from "./actions";

/** Cargar la cuenta de Mercado Pago que cobra. Las claves se escriben acá y
 *  no se vuelven a mostrar nunca: el servidor solo devuelve de quién son. */
export function CuentaMercadoPago({
  cargada,
  tieneAvisos,
}: {
  /** Ya hay una cuenta guardada desde la consola. */
  cargada: boolean;
  tieneAvisos: boolean;
}) {
  const [pendiente, startTransition] = useTransition();
  const [token, setToken] = useState("");
  const [secreto, setSecreto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);

  function guardar() {
    setError(null);
    setAviso(null);
    startTransition(async () => {
      const res = await guardarCuentaMP({ accessToken: token, webhookSecret: secreto });
      if (res.ok) {
        setToken("");
        setSecreto("");
        setAviso(`Guardada. Los próximos pagos van a la cuenta ${res.cuenta}.`);
      } else {
        setError(res.error);
      }
    });
  }

  function quitar() {
    setError(null);
    setAviso(null);
    startTransition(async () => {
      const res = await quitarCuentaMP();
      setConfirmarQuitar(false);
      if (res.ok) setAviso("Se quitó la cuenta cargada acá.");
      else setError(res.error);
    });
  }

  const campo =
    "w-full rounded-campo border border-linea bg-white px-3 py-2.5 font-mono text-[0.82rem] text-navy outline-none transition focus:border-magenta focus:shadow-[0_0_0_3px_rgba(181,12,197,.1)]";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (token.trim()) guardar();
      }}
      autoComplete="off"
    >
      <div className="grid gap-4">
        <label className="block">
          <span className="mb-1 block text-[0.82rem] font-semibold text-navy">Access Token de producción</span>
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={cargada ? "Escribí uno nuevo para reemplazar el guardado" : "APP_USR-…"}
            className={campo}
            spellCheck={false}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[0.82rem] font-semibold text-navy">Clave secreta de los avisos (webhooks)</span>
          <input
            type="password"
            value={secreto}
            onChange={(e) => setSecreto(e.target.value)}
            placeholder={tieneAvisos && cargada ? "Vacío = se conserva la guardada" : "La que muestra Mercado Pago al crear el webhook"}
            className={campo}
            spellCheck={false}
          />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-linea2 pt-4">
        <button
          type="submit"
          disabled={!token.trim() || pendiente}
          className="rounded-full px-5 py-2.5 text-[0.88rem] font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-45"
          style={{ background: "var(--grad)" }}
        >
          {pendiente ? "Comprobando…" : "Comprobar y guardar"}
        </button>
        {cargada ? (
          confirmarQuitar ? (
            <span className="flex items-center gap-2 text-[0.8rem] text-tinta">
              ¿Quitarla? Se vuelve a usar la de las variables del servidor, si hay.
              <button type="button" onClick={quitar} disabled={pendiente} className="font-semibold text-warn">
                Sí, quitar
              </button>
              <button type="button" onClick={() => setConfirmarQuitar(false)} className="font-semibold text-navy">
                No
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmarQuitar(true)}
              className="rounded-full border border-linea bg-white px-4 py-2 text-[0.82rem] font-semibold text-navy transition hover:border-tinta2"
            >
              Quitar cuenta
            </button>
          )
        ) : null}
      </div>

      {aviso ? (
        <p className="mt-4 rounded-campo border border-ok/25 bg-okbg px-3 py-2 text-[0.8rem] font-medium text-ok">{aviso}</p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 rounded-campo border border-warn/25 bg-warnbg px-3 py-2 text-[0.8rem] font-medium text-warn">
          {error}
        </p>
      ) : null}
    </form>
  );
}
