import "server-only";

import { analysisMode } from "@/lib/analysis/analyze";
import { MAX_TERMINOS } from "@/lib/analysis/collectors/mercado";
import { topeUsdAuditoria } from "@/lib/analysis/costo";
import { MAX_ANUNCIANTES, MAX_MERCADOS } from "@/lib/analysis/lecturas";
import { modeloDeAnalisis } from "@/lib/analysis/modelo";
import { direccionPublica } from "@/lib/consola/direccion";
import { consumoDeProveedores } from "@/lib/consola/proveedores";
import { credencialesMP } from "@/lib/pagos/credenciales";
import { ErrorMercadoPago, verificarCuenta } from "@/lib/pagos/mercadopago";
import { PRECIO_TEXTO } from "@/lib/pagos/precio";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluar, type EntradaLanzamiento } from "./checklist";
import { hechosManuales } from "./estado";

/** Junta lo comprobable para la lista de lanzamiento. Ninguna consulta gasta
 *  cupo: la de Mercado Pago es "de quién es esta clave" y las de SerpApi y
 *  Apify son las de cuenta, las mismas de /app/consumo. */

/** La empresa y cada competidor (anuncios + ficha), las búsquedas de la marca
 *  y las de "quién anuncia". */
export const SERP_POR_AUDITORIA = (1 + MAX_MERCADOS) * 2 + MAX_TERMINOS + MAX_ANUNCIANTES;

export async function revisarLanzamiento() {
  const admin = createAdminClient();
  const env = (k: string) => Boolean(process.env[k]?.trim());
  // Sin `head: true`: con head, PostgREST contesta 204 aunque la tabla no exista.
  const existe = async (tabla: string, columna: string) => {
    const { error } = await admin.from(tabla).select(columna).limit(1);
    return !error;
  };

  const [mp, consumo, modelo, hechos, pagos, secretos, direccion] = await Promise.all([
    credencialesMP(),
    consumoDeProveedores(),
    modeloDeAnalisis(admin),
    hechosManuales(),
    existe("pagos", "id"),
    existe("secretos", "clave"),
    direccionPublica(),
  ]);

  let cuenta: EntradaLanzamiento["mp"]["cuenta"] = null;
  if (mp.accessToken) {
    try {
      cuenta = await verificarCuenta(mp.accessToken);
    } catch (e) {
      cuenta = e instanceof ErrorMercadoPago && (e.status === 401 || e.status === 403) ? "rechazada" : null;
    }
  }

  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "") || null;
  const entrada: EntradaLanzamiento = {
    produccion: process.env.NODE_ENV === "production",
    appUrl,
    baseAviso: direccion.base,
    mp: { origen: mp.origen, hayToken: !!mp.accessToken, hayAvisos: !!mp.webhookSecret, ilegible: mp.ilegible, cuenta },
    analisis: {
      live: analysisMode() === "live",
      claveAnthropic: env("ANTHROPIC_API_KEY"),
      modelo: modelo.modelo,
      topeUsd: topeUsdAuditoria(),
    },
    proveedores: consumo.lecturas,
    serpPorAuditoria: SERP_POR_AUDITORIA,
    pagespeed: env("PAGESPEED_API_KEY"),
    mail: { resend: env("RESEND_API_KEY"), remitente: env("EMAIL_FROM") },
    inngest: env("INNGEST_EVENT_KEY") && env("INNGEST_SIGNING_KEY"),
    captcha: env("NEXT_PUBLIC_TURNSTILE_SITE_KEY") && env("TURNSTILE_SECRET_KEY"),
    tablas: { pagos, secretos },
    precio: PRECIO_TEXTO,
    hechos,
  };
  return { items: evaluar(entrada), cuentaMP: cuenta, origenMP: mp.origen };
}
