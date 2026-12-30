"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { esEmailValido, LARGOS } from "@/lib/diagnostico/validacion";
import s from "../_components/compra.module.css";
import m from "../_components/marca.module.css";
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
      className={s.formulario}
    >
      <div className={s.campo}>
        <div className={s.campoCab}>
          <label htmlFor="email" className={s.etiqueta}>
            Tu email
          </label>
          <span id="email-ayuda" className={s.ayuda}>
            Ahí te mandamos el link para cargar los datos de tu empresa.
          </span>
        </div>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="nombre@tuempresa.com.ar"
          maxLength={LARGOS.contact_email}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "email-ayuda email-error" : "email-ayuda"}
          className={s.input}
        />
        {error && (
          <p id="email-error" role="alert" className={s.error}>
            {error}
          </p>
        )}
      </div>
      <button type="submit" disabled={enviando} className={`${m.cta} ${s.ctaAncho}`}>
        {enviando ? "Un momento…" : <>Pagar {precio} <span aria-hidden="true">→</span></>}
      </button>
      <p className={s.acepta}>
        Al pagar aceptás los{" "}
        <Link href="/terminos" target="_blank">términos y condiciones</Link> y la{" "}
        <Link href="/privacidad" target="_blank">política de privacidad</Link>.
      </p>
      {puedeSimular && (
        <div className={s.equipo}>
          <span>Solo lo ve el equipo de Qualita. No cobra, pero la auditoría es real.</span>
          <button type="button" onClick={() => void pagar("/api/pagos/simular")} disabled={enviando} className={s.contorno}>
            Simular pago
          </button>
          <Link href="/pago/ejemplo" className={`${s.secundario} ${s.subrayado}`}>
            Ver el recorrido sin hacer una auditoría
          </Link>
        </div>
      )}
    </form>
  );
}
