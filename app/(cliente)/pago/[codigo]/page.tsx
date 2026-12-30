import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PantallaEsperandoPago } from "../../_components/PantallaEsperandoPago";
import { AbrirPago } from "./AbrirPago";
import { PagoDevuelto, PagoNoEncontrado } from "./Avisos";
import { estadoDelPago } from "./estado";
import { Reintentar } from "./Reintentar";

export const metadata: Metadata = {
  title: "Tu pago — Qualita Studio",
  robots: { index: false, follow: false },
};

/** La espera, en la pestaña de la web, mientras se paga en la de Mercado Pago.
 *  Cuando se acredita pasa sola al formulario. */
export default async function PagoPage({ params }: PageProps<"/pago/[codigo]">) {
  const { codigo } = await params;
  // Recorrido de prueba: la misma pantalla, sin pago.
  if (codigo === "ejemplo") {
    return (
      <PantallaEsperandoPago email="prueba@ejemplo.com">
        <Link href="/diagnostico?c=ejemplo" className="mt-8 inline-block font-semibold text-white underline">
          Prueba: seguir como si se hubiera acreditado
        </Link>
      </PantallaEsperandoPago>
    );
  }

  const estado = await estadoDelPago(codigo);
  if (!estado) return <PagoNoEncontrado />;
  const { pago, rechazado } = estado;
  if (pago.estado === "pagado") redirect(`/diagnostico?c=${pago.codigo}`);
  if (pago.estado === "devuelto") return <PagoDevuelto />;

  return (
    <PantallaEsperandoPago email={pago.email}>
      {rechazado ? (
        <p role="alert" className="mt-6 rounded-[12px] border border-white/15 bg-white/[0.08] px-4 py-3 text-[0.9rem]">
          Mercado Pago no aprobó el último intento. Podés probar con otro medio de pago.
        </p>
      ) : null}
      <AbrirPago codigo={pago.codigo} />
      <Link href="/pagar" className="mt-6 inline-block text-[0.85rem] text-white/70 underline hover:text-white">
        Volver a empezar
      </Link>
      <Reintentar />
    </PantallaEsperandoPago>
  );
}
