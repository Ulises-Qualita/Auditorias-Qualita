import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { pagoPorCodigo, ponerAlDia } from "@/lib/pagos/pagos";
import { PantallaSinInforme } from "../../_components/PantallaSinInforme";
import { Reintentar } from "./Reintentar";

export const metadata: Metadata = {
  title: "Tu pago — Qualita Studio",
  robots: { index: false, follow: false },
};

/** Adonde se vuelve de Mercado Pago. No mira los parámetros de la dirección:
 *  el estado se lo pregunta a la base y, si hace falta, a Mercado Pago. */
export default async function PagoPage({ params }: PageProps<"/pago/[codigo]">) {
  const { codigo } = await params;
  const previo = await pagoPorCodigo(codigo);
  if (!previo) {
    return (
      <PantallaSinInforme titulo="No encontramos este pago">
        Revisá que el link esté completo. Si ya pagaste, escribinos por WhatsApp y lo buscamos.
      </PantallaSinInforme>
    );
  }

  const { pago, ultimo } = await ponerAlDia(previo).catch((error) => {
    console.error("[pagos]", error instanceof Error ? error.message : error);
    return { pago: previo, ultimo: null };
  });
  if (pago.estado === "pagado") redirect(`/diagnostico?c=${pago.codigo}`);
  if (pago.estado === "devuelto") {
    return (
      <PantallaSinInforme titulo="Este pago fue devuelto">
        Si querés la auditoría, podés hacer un pago nuevo. Cualquier duda, escribinos.
      </PantallaSinInforme>
    );
  }

  const rechazado = ultimo === "rejected" || ultimo === "cancelled";
  return (
    <section className="flex flex-1 items-center px-[clamp(18px,5vw,32px)] py-24">
      <div className="mx-auto w-full max-w-[520px] text-center">
        <span aria-hidden="true" className="font-display text-[2rem] leading-[0.7] font-bold text-coral">
          *
        </span>
        <h1 className="mt-4 text-[1.6rem] font-bold">
          {rechazado ? "El pago no se aprobó" : "Estamos esperando la confirmación"}
        </h1>
        <p className="mt-3 text-tinta">
          {rechazado
            ? "Mercado Pago no pudo cobrarlo. Podés probar de nuevo con otro medio de pago."
            : `Si pagaste en efectivo o por transferencia puede demorar. Podés cerrar esta página: apenas se acredite te mandamos el link a ${pago.email}.`}
        </p>
        {rechazado ? (
          <Link
            href="/pagar"
            className="mt-7 inline-flex rounded-full bg-[image:var(--grad)] px-6 py-3 text-[0.92rem] font-bold text-white"
          >
            Probar de nuevo
          </Link>
        ) : (
          <Reintentar />
        )}
      </div>
    </section>
  );
}
