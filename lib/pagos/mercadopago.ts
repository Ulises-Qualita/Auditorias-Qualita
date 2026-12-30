import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

import { credencialesMP, type CuentaMP } from "./credenciales";

/** La API de Mercado Pago (Checkout Pro), por HTTP directo.
 *
 *  Las dos claves salen del panel "Tus integraciones" de la cuenta que cobra y
 *  se cargan en /app/configuracion (ver credenciales.ts); si no hay ninguna
 *  cargada ahí, se usan MERCADOPAGO_ACCESS_TOKEN y MERCADOPAGO_WEBHOOK_SECRET:
 *  - el Access Token: sin él no se puede cobrar.
 *  - la clave secreta de los avisos (webhooks): la que firma cada aviso. */

const API = "https://api.mercadopago.com";

export type PagoMP = {
  id: number | string;
  status: string;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
};

/** Mercado Pago no contestó o rechazó el pedido. Nunca lleva la clave. */
export class ErrorMercadoPago extends Error {
  constructor(
    mensaje: string,
    readonly status: number | null = null,
  ) {
    super(mensaje);
  }
}

export const cobrosConfigurados = async () => Boolean((await credencialesMP()).accessToken);

async function pedir<T>(ruta: string, init: RequestInit = {}, token?: string): Promise<T> {
  const clave = token ?? (await credencialesMP()).accessToken;
  if (!clave) throw new ErrorMercadoPago("Falta la cuenta de Mercado Pago");
  let res: Response;
  try {
    res = await fetch(`${API}${ruta}`, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${clave}`, "content-type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new ErrorMercadoPago("Mercado Pago no respondió");
  }
  if (!res.ok) throw new ErrorMercadoPago(`Mercado Pago respondió ${res.status}`, res.status);
  return (await res.json()) as T;
}

/** Crea el cobro y devuelve la dirección donde se paga. */
export async function crearCobro(pago: {
  id: string;
  codigo: string;
  email: string;
  monto: number;
}): Promise<string> {
  const app = process.env.APP_URL?.trim().replace(/\/+$/, "") ?? "";
  // Se paga en otra pestaña: la de la web sigue en /pago/[codigo].
  const vuelta = `${app}/pago/${pago.codigo}/listo`;
  const cobro = await pedir<{ init_point?: string }>("/checkout/preferences", {
    method: "POST",
    headers: { "x-idempotency-key": pago.id },
    body: JSON.stringify({
      items: [
        {
          id: "auditoria-digital",
          title: "Auditoría digital · Qualita Studio",
          quantity: 1,
          currency_id: "ARS",
          unit_price: pago.monto,
        },
      ],
      payer: { email: pago.email },
      external_reference: pago.id,
      statement_descriptor: "QUALITA",
      // Mercado Pago solo acepta volver a una dirección https: en local no va.
      ...(app.startsWith("https://")
        ? { back_urls: { success: vuelta, pending: vuelta, failure: vuelta }, auto_return: "approved" }
        : {}),
    }),
  });
  if (!cobro.init_point) throw new ErrorMercadoPago("Mercado Pago no devolvió el link de pago");
  return cobro.init_point;
}

export function leerPago(id: string): Promise<PagoMP> {
  return pedir<PagoMP>(`/v1/payments/${encodeURIComponent(id)}`);
}

/** De quién es un Access Token. Lo pregunta antes de guardarlo, para que la
 *  consola muestre a qué cuenta va la plata. 401/403 = clave rechazada. */
export async function verificarCuenta(token: string): Promise<CuentaMP> {
  const yo = await pedir<{ id?: number; nickname?: string; email?: string; site_id?: string }>("/users/me", {}, token);
  if (typeof yo.id !== "number") throw new ErrorMercadoPago("Mercado Pago no dijo de quién es la cuenta");
  return {
    id: yo.id,
    nickname: yo.nickname ?? null,
    email: yo.email ?? null,
    site_id: yo.site_id ?? null,
    prueba: token.startsWith("TEST-"),
  };
}

/** Los pagos hechos contra un cobro, del más nuevo al más viejo. */
export async function buscarPagos(referencia: string): Promise<PagoMP[]> {
  const q = new URLSearchParams({ external_reference: referencia, sort: "date_created", criteria: "desc" });
  const r = await pedir<{ results?: PagoMP[] }>(`/v1/payments/search?${q}`);
  // Se filtra de nuevo: si la API ignorara el parámetro, no nos puede dar el
  // pago de otra persona.
  return (r.results ?? []).filter((p) => p.external_reference === referencia);
}

/** ¿El aviso lo mandó Mercado Pago? HMAC-SHA256 sobre id, request-id y ts; lo
 *  que no viene se omite (así lo arma su SDK oficial). */
export function firmaValida(req: Request, secreto: string): boolean {
  const partes = Object.fromEntries(
    (req.headers.get("x-signature") ?? "").split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim().toLowerCase(), p.slice(i + 1).trim()];
    }),
  );
  if (!/^\d+$/.test(partes.ts ?? "") || !/^[0-9a-f]{64}$/i.test(partes.v1 ?? "")) return false;
  const id = new URL(req.url).searchParams.get("data.id")?.toLowerCase();
  const requestId = req.headers.get("x-request-id");
  const texto = `${id ? `id:${id};` : ""}${requestId ? `request-id:${requestId};` : ""}ts:${partes.ts};`;
  const esperado = createHmac("sha256", secreto).update(texto).digest();
  return timingSafeEqual(esperado, Buffer.from(partes.v1, "hex"));
}
