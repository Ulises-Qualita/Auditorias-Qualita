import "server-only";

import { headers } from "next/headers";

/** La dirección pública del sitio, para mostrar en la consola (el webhook de
 *  Mercado Pago, por ejemplo).
 *
 *  Manda el dominio desde el que se abre la consola: es el publicado. APP_URL
 *  puede estar mal o ser localhost, y entonces se avisa (`appUrlDistinta`).
 *  Solo para mostrar: los links de los mails siguen saliendo de APP_URL. */

const esLocal = (u: string) => /localhost|127\.0\.0\.1|\[::1\]/.test(u);

export type Direccion = {
  /** Lo que conviene mostrar. "https://<tu dominio>" si no se sabe. */
  base: string;
  enLocal: boolean;
  appUrlEnv: string | null;
  /** Abierta publicada y APP_URL no coincide con el dominio. */
  appUrlDistinta: boolean;
};

export async function direccionPublica(): Promise<Direccion> {
  const appUrlEnv = process.env.APP_URL?.trim().replace(/\/+$/, "") || null;
  let desdeAca: string | null = null;
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (host) desdeAca = `${h.get("x-forwarded-proto") ?? (esLocal(host) ? "http" : "https")}://${host}`;
  } catch {
    desdeAca = null;
  }
  const enLocal = !desdeAca || esLocal(desdeAca);
  const base = !enLocal && desdeAca ? desdeAca : appUrlEnv && !esLocal(appUrlEnv) ? appUrlEnv : "https://<tu dominio>";
  return { base, enLocal, appUrlEnv, appUrlDistinta: !enLocal && appUrlEnv !== desdeAca };
}
