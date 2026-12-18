"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const CADA_MS = 6_000;
/** Unos 3 minutos: una tarjeta se acredita en segundos, y lo demás llega por mail. */
const VECES = 30;

/** Vuelve a pedir la página hasta que el pago se acredite. */
export function Reintentar() {
  const router = useRouter();
  useEffect(() => {
    let veces = 0;
    const reloj = setInterval(() => {
      if (document.hidden) return;
      veces += 1;
      if (veces > VECES) clearInterval(reloj);
      else router.refresh();
    }, CADA_MS);
    return () => clearInterval(reloj);
  }, [router]);
  return null;
}
