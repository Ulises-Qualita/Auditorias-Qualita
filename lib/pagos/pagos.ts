import "server-only";

import { avisarEquipo, enviarLinkFormulario } from "@/lib/email/pagos";
import { createAdminClient } from "@/lib/supabase/admin";
import { buscarPagos, leerPago, type PagoMP } from "./mercadopago";
import { PRECIO_PRUEBA_ARS, textoPrecio } from "./precio";

/** El ciclo de un pago: pendiente → pagado → (devuelto).
 *
 *  Un pago se acredita SOLO con lo que contesta la API de Mercado Pago, nunca
 *  con lo que trae el aviso ni la dirección de vuelta: los dos los puede
 *  fabricar cualquiera. */

export type Pago = {
  id: string;
  codigo: string;
  email: string;
  monto: number;
  estado: "pendiente" | "pagado" | "devuelto";
  mp_payment_id: string | null;
  aviso_enviado_en: string | null;
  usado_en: string | null;
  diagnostic_id: string | null;
};

const COLUMNAS = "id, codigo, email, monto, estado, mp_payment_id, aviso_enviado_en, usado_en, diagnostic_id";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function leer(columna: "id" | "codigo", valor: string): Promise<Pago | null> {
  if (!UUID.test(valor)) return null;
  const { data, error } = await createAdminClient()
    .from("pagos")
    .select(COLUMNAS)
    .eq(columna, valor)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el pago (¿falta docs/migracion-pagos.sql?): ${error.message}`);
  return data as Pago | null;
}

export const pagoPorCodigo = (codigo: string) => leer("codigo", codigo);

/** Vuelca en la base lo que Mercado Pago dice de un pago. Se puede llamar las
 *  veces que haga falta: acreditar y avisar pasan una sola vez. */
export async function aplicarPago(mp: PagoMP): Promise<void> {
  const pago = await leer("id", mp.external_reference ?? "");
  // Un cobro de la misma cuenta que no salió de esta app.
  if (!pago) return;
  const mpId = String(mp.id);
  const supabase = createAdminClient();

  if (mp.status === "refunded" || mp.status === "charged_back") {
    const { error } = await supabase
      .from("pagos")
      .update({ estado: "devuelto" })
      .eq("id", pago.id)
      .eq("mp_payment_id", mpId);
    if (error) throw new Error(`No se pudo registrar la devolución: ${error.message}`);
    return;
  }
  if (mp.status !== "approved") return;

  if (mp.currency_id !== "ARS" || mp.transaction_amount < pago.monto) {
    await avisarEquipo(
      "Un pago no coincide con el precio",
      [`Mercado Pago aprobó el pago ${mpId} de ${pago.email} por ${mp.currency_id} ${mp.transaction_amount}, y se esperaban ARS ${pago.monto}.`, "No se habilitó el formulario. Revisalo en Mercado Pago."],
      `pago-monto-${mpId}`,
    );
    return;
  }

  if (pago.mp_payment_id && pago.mp_payment_id !== mpId) {
    await avisarEquipo(
      "Un cliente pagó dos veces",
      [`${pago.email} tiene dos pagos aprobados por la misma auditoría: ${pago.mp_payment_id} y ${mpId}.`, "Habría que devolverle uno desde Mercado Pago."],
      `pago-doble-${mpId}`,
    );
    return;
  }

  if (pago.estado === "pendiente") {
    const { error } = await supabase
      .from("pagos")
      .update({ estado: "pagado", mp_payment_id: mpId, pagado_en: new Date().toISOString() })
      .eq("id", pago.id)
      .eq("estado", "pendiente");
    if (error) throw new Error(`No se pudo acreditar el pago: ${error.message}`);
  }

  // Si el mail falló la vez anterior, el próximo aviso lo manda. La clave de
  // idempotencia evita que salga repetido.
  if (pago.estado !== "devuelto" && !pago.aviso_enviado_en && !pago.usado_en) {
    const mail = await enviarLinkFormulario(pago);
    // Los simulados no son ventas. Los de prueba sí se avisan, y lo dicen.
    if (!mpId.startsWith("simulado-")) {
      const prueba = pago.monto === PRECIO_PRUEBA_ARS;
      await avisarEquipo(
        `${prueba ? "Compra de prueba" : "Nuevo pago"} en Auditorías: ${textoPrecio(pago.monto)}`,
        [
          `${pago.email} pagó ${textoPrecio(pago.monto)} por una auditoría. Es el pago ${mpId} de Mercado Pago.`,
          mail.enviado
            ? "Ya le mandamos el link al formulario. Cuando lo complete, la auditoría arranca sola."
            : "El mail con el link al formulario no salió. Si no lo completó desde la web, hay que pasárselo.",
        ],
        `pago-nuevo-${pago.id}`,
        "/app/pagos",
      );
    }
    // Al final: si uno de los dos tiró, el próximo aviso reintenta ambos.
    if (mail.enviado) {
      await supabase.from("pagos").update({ aviso_enviado_en: new Date().toISOString() }).eq("id", pago.id);
    }
  }
}

export async function aplicarPagoPorId(mpId: string): Promise<void> {
  await aplicarPago(await leerPago(mpId));
}

/** La persona volvió de pagar y todavía no nos llegó el aviso: se pregunta.
 *  Devuelve el pago al día y en qué quedó el último intento. */
export async function ponerAlDia(pago: Pago): Promise<{ pago: Pago; ultimo: string | null }> {
  if (pago.estado !== "pendiente") return { pago, ultimo: null };
  const intentos = await buscarPagos(pago.id);
  const aprobado = intentos.find((p) => p.status === "approved");
  if (aprobado) {
    try {
      await aplicarPago(aprobado);
    } catch (error) {
      // Un mail que no salió no puede frenar a quien ya pagó.
      console.error("[pagos]", error instanceof Error ? error.message : error);
    }
  }
  return { pago: (await leer("id", pago.id)) ?? pago, ultimo: intentos[0]?.status ?? null };
}

/** Toma el pago para una auditoría. Atómico: dos envíos a la vez no pueden
 *  usar el mismo. */
export async function usarPago(
  supabase: ReturnType<typeof createAdminClient>,
  codigo: string,
): Promise<{ ok: true; id: string } | { ok: false; motivo: "sin_pago" | "usado" | "error" }> {
  const { data, error } = await supabase
    .from("pagos")
    .update({ usado_en: new Date().toISOString() })
    .eq("codigo", codigo)
    .eq("estado", "pagado")
    .is("usado_en", null)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error(`[pagos] no se pudo usar el pago (¿falta docs/migracion-pagos.sql?): ${error.message}`);
    return { ok: false, motivo: "error" };
  }
  if (data) return { ok: true, id: data.id as string };
  const pago = await leer("codigo", codigo).catch(() => null);
  return { ok: false, motivo: pago?.estado === "pagado" && pago.usado_en ? "usado" : "sin_pago" };
}

/** El alta falló después de tomar el pago: queda libre para reintentar. */
export async function liberarPago(supabase: ReturnType<typeof createAdminClient>, id: string): Promise<void> {
  const { error } = await supabase.from("pagos").update({ usado_en: null }).eq("id", id);
  if (error) console.error(`[pagos] el pago ${id} quedó tomado sin auditoría: ${error.message}`);
}

/** Reserva el único reintento automático de una auditoría paga. */
export async function reservarReintento(diagnosticId: string): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from("pagos")
    .update({ reintentado_en: new Date().toISOString() })
    .eq("diagnostic_id", diagnosticId)
    .is("reintentado_en", null)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`No se pudo reservar el reintento: ${error.message}`);
  return Boolean(data);
}
