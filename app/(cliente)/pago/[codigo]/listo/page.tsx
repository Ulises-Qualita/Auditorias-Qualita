import type { Metadata } from "next";
import Link from "next/link";

import { TarjetaMensaje } from "../../../_components/Compra";
import s from "../../../_components/compra.module.css";
import { PagoDevuelto, PagoNoEncontrado } from "../Avisos";
import { estadoDelPago } from "../estado";
import { Reintentar } from "../Reintentar";

export const metadata: Metadata = {
  title: "Tu pago — Qualita Studio",
  robots: { index: false, follow: false },
};

/** Adonde vuelve la pestaña de Mercado Pago. El formulario se abre en la otra,
 *  la de la web: acá no se abre solo, para que no queden dos. */
export default async function PagoListoPage({ params }: PageProps<"/pago/[codigo]/listo">) {
  const { codigo } = await params;
  const estado = await estadoDelPago(codigo);
  if (!estado) return <PagoNoEncontrado />;
  const { pago, rechazado } = estado;
  if (pago.estado === "devuelto") return <PagoDevuelto />;

  const pagado = pago.estado === "pagado";
  return (
    <TarjetaMensaje
      titulo={
        pagado
          ? "Recibimos tu pago"
          : rechazado
            ? "El pago no se aprobó"
            : "Estamos esperando la confirmación"
      }
      girando={!pagado && !rechazado}
    >
      <p style={{ fontSize: 17, maxWidth: 520 }}>
        {pagado
          ? "Ya podés cerrar esta pestaña. El formulario te espera en la anterior, donde empezaste la compra."
          : rechazado
            ? "Mercado Pago no pudo cobrarlo. Podés probar de nuevo con otro medio de pago."
            : `Si pagaste en efectivo o por transferencia puede demorar. Podés cerrar esta página: apenas se acredite te mandamos el link a ${pago.email}.`}
      </p>
      {pagado ? (
        <Link href={`/diagnostico?c=${pago.codigo}`} className={s.contorno}>
          ¿La cerraste? Seguí acá
        </Link>
      ) : rechazado ? (
        <Link href="/pagar" className={s.contorno}>
          Probar de nuevo
        </Link>
      ) : (
        <Reintentar />
      )}
    </TarjetaMensaje>
  );
}
