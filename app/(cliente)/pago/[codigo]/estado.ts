import "server-only";

import { pagoPorCodigo, ponerAlDia, type Pago } from "@/lib/pagos/pagos";

/** El pago al día, para las dos pestañas. No mira los parámetros de la
 *  dirección: le pregunta a la base y, si hace falta, a Mercado Pago. */
export async function estadoDelPago(codigo: string): Promise<{ pago: Pago; rechazado: boolean } | null> {
  const previo = await pagoPorCodigo(codigo);
  if (!previo) return null;
  const { pago, ultimo } = await ponerAlDia(previo).catch((error) => {
    console.error("[pagos]", error instanceof Error ? error.message : error);
    return { pago: previo, ultimo: null };
  });
  return { pago, rechazado: ultimo === "rejected" || ultimo === "cancelled" };
}
