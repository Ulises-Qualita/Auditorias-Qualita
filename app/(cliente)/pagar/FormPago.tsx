"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { esEmailValido, LARGOS } from "@/lib/diagnostico/validacion";
import { abrirPestania, guardarLinkDePago } from "@/lib/pagos/pestania";

export function FormPago({ precio }: { precio: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Solo para el equipo: lo decide el servidor (ver la ruta de simular).
  const [puedeSimular, setPuedeSimular] = useState(false);

  useEffect(() => {
    const control = new AbortController();
    fetch("/api/pagos/simular", { signal: control.signal })
      .then((res) => res.json())
      .then((cuerpo) => setPuedeSimular(cuerpo?.disponible === true))
      .catch(() => {});
    return () => control.abort();
  }, []);

  async function pagar(ruta: "/api/pagos" | "/api/pagos/simular") {
    if (enviando) return;
    if (!esEmailValido(email)) {
      setError(email.trim() ? "El email no es válido" : "Falta tu email");
      return;
    }
    setError(null);
    setEnviando(true);
    // Mercado Pago va en otra pestaña; esta queda esperando el pago.
    const pestania = ruta === "/api/pagos" ? abrirPestania() : null;
    try {
      const res = await fetch(ruta, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const cuerpo = await res.json().catch(() => null);
      if (res.ok && typeof cuerpo?.url === "string") {
        if (typeof cuerpo.codigo === "string") {
          // Si el browser bloqueó la pestaña, la espera ofrece abrirla.
          guardarLinkDePago(cuerpo.codigo, cuerpo.url);
          pestania?.location.replace(cuerpo.url);
          router.push(`/pago/${cuerpo.codigo}`);
        } else {
          router.push(cuerpo.url); // el simulado: ya está pago
        }
        return; // sigue en "enviando": ya se está yendo
      }
      setError(cuerpo?.error ?? "No pudimos iniciar el pago. Probá en un momento.");
    } catch {
      setError("No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.");
    }
    pestania?.close();
    setEnviando(false);
  }

  return (
    <form
      onSubmit={(evento) => {
        evento.preventDefault();
        void pagar("/api/pagos");
      }}
      noValidate
      className="mt-8">
      <label htmlFor="email" className="mb-1 block text-[0.9rem] font-semibold text-navy">
        Tu email
      </label>
      <p id="email-ayuda" className="mb-2 text-[0.82rem] text-tinta2">
        Ahí te mandamos el link para cargar los datos de tu empresa.
      </p>
      <input
        id="email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="vos@tuempresa.com"
        maxLength={LARGOS.contact_email}
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setError(null);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "email-ayuda email-error" : "email-ayuda"}
        className={`w-full rounded-[12px] border-[1.5px] bg-white px-4 py-3.5 text-base text-navy transition outline-none placeholder:text-tinta2 focus:border-magenta focus:shadow-[0_0_0_4px_rgba(181,12,197,.1)] ${error ? "border-warn" : "border-linea"}`}
      />
      {error && (
        <p id="email-error" role="alert" className="mt-1.5 text-[0.82rem] text-warn">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando}
        className="mt-5 inline-flex w-full items-center justify-center rounded-[11px] bg-[image:var(--grad)] px-[26px] py-3.5 text-[0.95rem] font-semibold text-white shadow-[0_6px_18px_rgba(181,12,197,.28)] transition hover:not-disabled:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
      >
        {enviando ? "Un momento…" : `Pagar ${precio}`}
      </button>
      {puedeSimular && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => void pagar("/api/pagos/simular")}
            disabled={enviando}
            className="inline-flex w-full items-center justify-center rounded-[11px] border-[1.5px] border-linea bg-white px-[26px] py-3.5 text-[0.95rem] font-semibold text-navy transition hover:not-disabled:border-tinta2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Simular pago
          </button>
          <p className="mt-2 text-[0.82rem] text-tinta2">
            Este botón lo ve solo el equipo de Qualita. No cobra, pero la auditoría es real.{" "}
            <Link href="/pago/ejemplo" className="font-semibold text-magenta underline">
              Ver el recorrido sin hacer una auditoría
            </Link>
          </p>
        </div>
      )}
      <p className="mt-4 text-[0.82rem] text-tinta2">
        El pago se hace en Mercado Pago, en una pestaña nueva: nosotros no vemos los datos de tu
        tarjeta. Cuando se acredita, acá mismo cargás los datos de tu empresa y arrancamos.
      </p>
    </form>
  );
}
