import type { Metadata } from "next";

import { precioDeCompra, productoAbierto, puedeComprar } from "@/lib/lanzamiento/estado";
import { textoPrecio } from "@/lib/pagos/precio";
import { PantallaSinInforme } from "../_components/PantallaSinInforme";
import { FormPago } from "./FormPago";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Pedir mi auditoría — Qualita Studio",
    description: "Auditoría digital de tu empresa, con un informe claro por canal. Pago único.",
    ...((await productoAbierto()) ? {} : { robots: { index: false, follow: false } }),
  };
}

const INCLUYE = [
  "Tu sitio, tus vías de contacto y tu medición, revisados página por página",
  "Cómo aparecés en Google y qué anuncios tenés en Google y en Meta",
  "La comparación con hasta tres competidores",
  "Qué conviene arreglar primero y por qué",
];

export default async function PagarPage() {
  // Cerrado al público: solo compra el equipo con sesión (para probar).
  if (!(await puedeComprar())) {
    return (
      <PantallaSinInforme titulo="Estamos preparando las auditorías">
        Todavía no están disponibles. Si querés que te avisemos cuando abran, o tenés una consulta, escribinos.
      </PantallaSinInforme>
    );
  }
  const { monto, prueba } = await precioDeCompra();
  const precio = textoPrecio(monto);
  return (
    <div className="mx-auto w-full max-w-[600px] px-[clamp(18px,5vw,32px)] pt-12 pb-28">
      <span className="inline-flex items-center gap-2.5 text-[0.7rem] font-bold tracking-[0.2em] text-magenta uppercase">
        <span aria-hidden="true" className="h-0.5 w-5 flex-none rounded-sm bg-coral" />
        Auditoría digital
      </span>
      <h1 className="mt-4 font-display text-[1.55rem] leading-tight font-semibold text-navy">
        Pedí la auditoría de tu empresa
      </h1>
      <p className="mt-5 font-display text-[clamp(2.4rem,9vw,3.4rem)] leading-none font-semibold text-navy">
        {precio}
      </p>
      <p className="mt-2 text-tinta">Pago único. Sin suscripción.</p>

      <ul className="mt-8 border-t border-linea">
        {INCLUYE.map((item) => (
          <li key={item} className="flex gap-3 border-b border-linea py-3.5 text-[0.95rem] text-navy">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 flex-none text-magenta" aria-hidden="true">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
            {item}
          </li>
        ))}
      </ul>

      {prueba ? (
        <p className="mt-6 rounded-[12px] border border-mid/30 bg-midbg px-4 py-3 text-[0.85rem] font-medium text-mid">
          Compra de prueba del equipo: es un pago real por {precio} y habilita una auditoría real. Se apaga en la
          consola, en Lanzamiento.
        </p>
      ) : null}
      <FormPago precio={precio} />
    </div>
  );
}
