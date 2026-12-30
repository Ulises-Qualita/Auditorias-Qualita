import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import s from "../../_components/compra.module.css";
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
        <div className={s.equipo}>
          <span>Recorrido de prueba: simulá la respuesta de Mercado Pago</span>
          <Link href="/diagnostico?c=ejemplo" className={s.contorno}>
            Pago acreditado →
          </Link>
        </div>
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
        <p role="alert" className={s.aviso} style={{ maxWidth: 520 }}>
          Mercado Pago no aprobó el último intento. Podés probar con otro medio de pago.
        </p>
      ) : null}
      <div className={s.acciones}>
        <AbrirPago codigo={pago.codigo} />
        <Link href="/pagar" className={`${s.secundario} ${s.subrayado}`}>
          Volver a empezar
        </Link>
      </div>
      <Reintentar />
    </PantallaEsperandoPago>
  );
}
