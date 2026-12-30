"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const CADA_MS = 5_000;
/** Unos 30 minutos con la página a la vista. Después alcanza con recargarla, y
 *  el link llega igual por mail. */
const VECES = 360;

/** Vuelve a pedir la página hasta que el pago se acredite. Mientras se paga,
 *  esta pestaña queda oculta: ahí no consulta, y al volver lo hace enseguida. */
export function Reintentar() {
  const router = useRouter();
  useEffect(() => {
    let veces = 0;
    const consultar = () => {
      if (document.hidden || veces >= VECES) return;
      veces += 1;
      router.refresh();
    };
    const reloj = setInterval(consultar, CADA_MS);
    document.addEventListener("visibilitychange", consultar);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", consultar);
    };
  }, [router]);
  return null;
}
