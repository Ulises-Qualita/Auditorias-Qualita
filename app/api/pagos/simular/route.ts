import { NextResponse } from "next/server";
import { z } from "zod";

import { exigirEquipo } from "@/lib/consola/sesion";
import { LARGOS } from "@/lib/diagnostico/validacion";
import { aplicarPago } from "@/lib/pagos/pagos";
import { PRECIO_ARS } from "@/lib/pagos/precio";
import { esDeOtroSitio, leerJsonConTope } from "@/lib/seguridad/formulario";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

/** Pagos de mentira, para probar el recorrido sin Mercado Pago.
 *
 *  La auditoría que habilitan es REAL y cuesta plata, así que no puede quedar
 *  abierto: anda en local y, publicado, solo con la sesión de la consola. */
async function permitido(): Promise<boolean> {
  if (process.env.NODE_ENV === "development") return true;
  return exigirEquipo().then(
    () => true,
    () => false,
  );
}

const schema = z.object({
  email: z.string({ error: "Falta tu email" }).trim().max(LARGOS.contact_email).toLowerCase().email("El email no es válido"),
});

const rechazo = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Le dice a /pagar si tiene que mostrar el botón. */
export async function GET() {
  return NextResponse.json({ disponible: await permitido() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  if (esDeOtroSitio(req)) return rechazo("Pedido no permitido", 403);
  if (!(await permitido())) return rechazo("No autorizado", 403);
  const leido = await leerJsonConTope(req);
  if (!leido.ok) return rechazo(leido.error, leido.status);
  const datos = schema.safeParse(leido.body);
  if (!datos.success) return rechazo(datos.error.issues[0]?.message ?? "Datos inválidos", 400);

  const { data: pago, error } = await createAdminClient()
    .from("pagos")
    .insert({ email: datos.data.email, monto: PRECIO_ARS })
    .select("id, codigo")
    .single();
  if (error || !pago) {
    console.error(`[pagos] no se pudo simular: ${error?.message}`);
    return rechazo("No pudimos simular el pago. Probá en un momento.", 500);
  }

  try {
    // El mismo camino que un aviso de Mercado Pago aprobado.
    await aplicarPago({
      id: `simulado-${pago.id}`,
      status: "approved",
      external_reference: pago.id,
      transaction_amount: PRECIO_ARS,
      currency_id: "ARS",
    });
  } catch (e) {
    // Si lo que falló fue el mail, el pago ya está acreditado y se sigue igual.
    console.error("[pagos] simulado:", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ url: `/pago/${pago.codigo}` }, { status: 201 });
}
