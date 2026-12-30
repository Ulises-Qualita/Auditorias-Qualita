import type { Metadata } from "next";
import Link from "next/link";

import { PagoDevuelto, PagoNoEncontrado } from "../Avisos";
import { estadoDelPago } from "../estado";
import { Reintentar } from "../Reintentar";

export const metadata: Metadata = {
  title: "Tu pago — Qualita Studio",
  robots: { index: false, follow: false },
};

const BOTON = "mt-7 inline-flex rounded-full border border-linea bg-white px-6 py-3 text-[0.92rem] font-bold text-navy";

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
    <section className="flex flex-1 items-center px-[clamp(18px,5vw,32px)] py-24">
      <div className="mx-auto w-full max-w-[520px] text-center">
        <span aria-hidden="true" className="font-display text-[2rem] leading-[0.7] font-bold text-coral">
          *
        </span>
        <h1 className="mt-4 text-[1.6rem] font-bold">
          {pagado ? "Recibimos tu pago" : rechazado ? "El pago no se aprobó" : "Estamos esperando la confirmación"}
        </h1>
        <p className="mt-3 text-tinta">
          {pagado
            ? "Ya podés cerrar esta pestaña. El formulario te espera en la anterior, donde empezaste la compra."
            : rechazado
              ? "Mercado Pago no pudo cobrarlo. Podés probar de nuevo con otro medio de pago."
              : `Si pagaste en efectivo o por transferencia puede demorar. Podés cerrar esta página: apenas se acredite te mandamos el link a ${pago.email}.`}
        </p>
        {pagado ? (
          <Link href={`/diagnostico?c=${pago.codigo}`} className={BOTON}>
            ¿La cerraste? Seguí acá
          </Link>
        ) : rechazado ? (
          <Link href="/pagar" className={BOTON}>
            Probar de nuevo
          </Link>
        ) : (
          <Reintentar />
        )}
      </div>
    </section>
  );
}
