import { NextResponse } from "next/server";
import { z } from "zod";

import { LARGOS } from "@/lib/diagnostico/validacion";
import { precioDeCompra, puedeComprar } from "@/lib/lanzamiento/estado";
import { cobrosConfigurados, crearCobro } from "@/lib/pagos/mercadopago";
import { esDeOtroSitio, huellaDe, ipDe, leerJsonConTope, permisoEnvio } from "@/lib/seguridad/formulario";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 30;

const schema = z.object({
  email: z.string({ error: "Falta tu email" }).trim().max(LARGOS.contact_email).toLowerCase().email("El email no es válido"),
});

const rechazo = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Arranca una compra: anota el pago en 'pendiente' y devuelve la dirección de
 *  Mercado Pago (va en otra pestaña) y el código para la pantalla de espera. El precio lo pone el servidor, nunca el pedido. */
export async function POST(req: Request) {
  if (esDeOtroSitio(req)) return rechazo("Pedido no permitido", 403);
  const leido = await leerJsonConTope(req);
  if (!leido.ok) return rechazo(leido.error, leido.status);
  const datos = schema.safeParse(leido.body);
  if (!datos.success) return rechazo(datos.error.issues[0]?.message ?? "Datos inválidos", 400);

  // Con el producto cerrado solo compra el equipo (para probar con un pago real).
  if (!(await puedeComprar())) return rechazo("Las auditorías todavía no están abiertas.", 403);

  if (!(await cobrosConfigurados())) {
    console.error("[pagos] falta la cuenta de Mercado Pago: no se puede cobrar");
    return rechazo("Los pagos no están disponibles en este momento. Escribinos y lo resolvemos.", 503);
  }

  const supabase = createAdminClient();
  const permiso = await permisoEnvio(supabase, huellaDe(ipDe(req)));
  if (permiso === "ip") return rechazo("Hiciste varios intentos seguidos. Probá de nuevo en una hora.", 429);
  if (permiso !== "ok") return rechazo("No pudimos iniciar el pago. Probá en un momento.", 503);

  // El precio de prueba del equipo lo decide el servidor, igual que el normal.
  const { monto } = await precioDeCompra();
  const { data: pago, error } = await supabase
    .from("pagos")
    .insert({ email: datos.data.email, monto })
    .select("id, codigo, email, monto")
    .single();
  if (error || !pago) {
    console.error(`[pagos] no se pudo crear (¿falta docs/migracion-pagos.sql?): ${error?.message}`);
    return rechazo("No pudimos iniciar el pago. Probá en un momento.", 500);
  }

  try {
    return NextResponse.json({ url: await crearCobro(pago), codigo: pago.codigo }, { status: 201 });
  } catch (e) {
    console.error(`[pagos] cobro ${pago.id}: ${e instanceof Error ? e.message : "error"}`);
    return rechazo("No pudimos conectarnos con Mercado Pago. Probá en un momento.", 502);
  }
}
