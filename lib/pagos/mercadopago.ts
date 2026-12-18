import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** La API de Mercado Pago (Checkout Pro), por HTTP directo.
 *
 *  Variables, las dos del panel "Tus integraciones" y solo del servidor:
 *  - MERCADOPAGO_ACCESS_TOKEN: sin ella no se puede cobrar.
 *  - MERCADOPAGO_WEBHOOK_SECRET: la clave que firma los avisos. */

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

export const cobrosConfigurados = () => Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim());

async function pedir<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const clave = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!clave) throw new ErrorMercadoPago("Falta MERCADOPAGO_ACCESS_TOKEN");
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
  const vuelta = `${app}/pago/${pago.codigo}`;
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
