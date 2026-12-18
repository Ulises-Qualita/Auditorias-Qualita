"use client";

import { useEffect, useRef } from "react";

/** El control anti-bot de Cloudflare (Turnstile). La clave del sitio es
 *  pública; el comprobante que devuelve vale una sola vez y por 5 minutos, y
 *  lo juzga el servidor (lib/seguridad/formulario.ts). */

type Turnstile = {
  render: (caja: HTMLElement, opciones: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export const CLAVE_CAPTCHA = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";

let carga: Promise<Turnstile> | null = null;

function cargar(): Promise<Turnstile> {
  carga ??= new Promise<Turnstile>((listo, fallo) => {
    if (window.turnstile) return listo(window.turnstile);
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => (window.turnstile ? listo(window.turnstile) : fallo(new Error("sin turnstile")));
    script.onerror = () => {
      script.remove();
      fallo(new Error("no cargó"));
    };
    document.head.appendChild(script);
  }).catch((error) => {
    carga = null; // que se pueda reintentar
    throw error;
  });
  return carga;
}

/** Para pedir un comprobante nuevo, el padre le cambia la `key`. */
export function Captcha({ onToken, onFalla }: { onToken: (token: string) => void; onFalla: () => void }) {
  const caja = useRef<HTMLDivElement>(null);
  const avisos = useRef({ onToken, onFalla });
  useEffect(() => {
    avisos.current = { onToken, onFalla };
  });

  useEffect(() => {
    let id: string | null = null;
    let vivo = true;
    cargar()
      .then((turnstile) => {
        if (!vivo || !caja.current) return;
        id = turnstile.render(caja.current, {
          sitekey: CLAVE_CAPTCHA,
          theme: "light",
          size: "flexible",
          language: "es",
          callback: (token: string) => avisos.current.onToken(token),
          "expired-callback": () => avisos.current.onToken(""),
          "error-callback": () => avisos.current.onFalla(),
        });
      })
      .catch(() => {
        if (vivo) avisos.current.onFalla();
      });
    return () => {
      vivo = false;
      if (id) window.turnstile?.remove(id);
    };
  }, []);

  return <div ref={caja} className="mt-6 min-h-[65px]" />;
}
