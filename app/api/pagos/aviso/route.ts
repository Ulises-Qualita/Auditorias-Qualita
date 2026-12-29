import { NextResponse } from "next/server";

import { credencialesMP } from "@/lib/pagos/credenciales";
import { ErrorMercadoPago, firmaValida } from "@/lib/pagos/mercadopago";
import { aplicarPagoPorId } from "@/lib/pagos/pagos";

export const runtime = "nodejs";
// Mercado Pago espera la respuesta 22 segundos.
export const maxDuration = 30;

/** El aviso de Mercado Pago (webhook, evento "Pagos"). Del aviso solo se usa
 *  el número de pago: el estado y el monto se le preguntan a su API. Si algo
 *  falla se contesta 500 y Mercado Pago lo vuelve a mandar. */
export async function POST(req: Request) {
  const secreto = (await credencialesMP()).webhookSecret;
  if (!secreto) {
    console.error("[pagos] falta la clave de los avisos de Mercado Pago: se rechaza el aviso");
    return new NextResponse(null, { status: 503 });
  }
  if (!firmaValida(req, secreto)) {
    console.warn("[pagos] aviso con firma inválida");
    return new NextResponse(null, { status: 401 });
  }

  const params = new URL(req.url).searchParams;
  const id = params.get("data.id") ?? "";
  if ((params.get("type") ?? params.get("topic")) !== "payment" || !/^\d{1,30}$/.test(id)) {
    return new NextResponse(null, { status: 200 });
  }

  try {
    await aplicarPagoPorId(id);
  } catch (error) {
    // El botón "simular" de su panel manda un pago que no existe.
    if (error instanceof ErrorMercadoPago && error.status === 404) return new NextResponse(null, { status: 200 });
    console.error(`[pagos] aviso ${id}: ${error instanceof Error ? error.message : "error"}`);
    return new NextResponse(null, { status: 500 });
  }
  return new NextResponse(null, { status: 200 });
}
