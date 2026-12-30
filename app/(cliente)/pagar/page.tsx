import type { Metadata } from "next";
import Link from "next/link";

import { precioDeCompra, productoAbierto, puedeComprar } from "@/lib/lanzamiento/estado";
import { CUOTAS_TEXTO, PRECIO_ANTERIOR_TEXTO, textoPrecio } from "@/lib/pagos/precio";
import { Costado, Marco, Titulo } from "../_components/Compra";
import s from "../_components/compra.module.css";
import m from "../_components/marca.module.css";
import { PantallaSinInforme } from "../_components/PantallaSinInforme";
import { Tilde } from "../_landing/iconos";
import { FormPago } from "./FormPago";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Pedir mi auditoría — Qualita Studio",
    description: "Auditoría digital de tu empresa, con un informe claro por canal. Pago único.",
    alternates: { canonical: "/pagar" },
    ...((await productoAbierto()) ? {} : { robots: { index: false, follow: false } }),
  };
}

const INCLUYE = [
  "Tu sitio, tus vías de contacto y tu medición, revisados página por página.",
  "Cómo aparecés en Google y qué anuncios tenés en Google y en Meta.",
  "Tu Instagram: qué comunica, qué funciona y qué cambiar.",
  "La comparación con hasta tres competidores.",
  "Qué conviene arreglar primero y por qué.",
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
    <Marco
      costado={
        <Costado titulo="Así sigue" nota="Analizamos información pública. No pedimos accesos ni contraseñas.">
          <ol>
            <li><b>1.</b> Pagás en Mercado Pago.</li>
            <li><b>2.</b> Completás los datos de tu empresa (2 pasos cortos).</li>
            <li><b>3.</b> En 15 a 20 minutos tenés tu auditoría en un link.</li>
          </ol>
        </Costado>
      }
    >
      <div className={s.tarjeta}>
        <span className={m.mk}>Auditoría digital</span>
        <Titulo claro="Pedí la auditoría" magenta="de tu empresa." />
        <div className={s.precio}>
          {!prueba && PRECIO_ANTERIOR_TEXTO && <s>{PRECIO_ANTERIOR_TEXTO}</s>}
          <div>
            <strong>{precio}</strong>
            {!prueba && CUOTAS_TEXTO && <span>o {CUOTAS_TEXTO}</span>}
          </div>
          <span>Pago único. Sin suscripción.</span>
        </div>
        <ul className={s.incluye}>
          {INCLUYE.map((item) => (
            <li key={item}><span><Tilde /></span>{item}</li>
          ))}
        </ul>
        {prueba ? (
          <p className={`${s.aviso} ${s.avisoNeutro}`}>
            Compra de prueba del equipo: es un pago real por {precio} y habilita una auditoría real. Se apaga en la
            consola, en Pagos.
          </p>
        ) : null}
        <p className={`${s.aviso} ${s.avisoNeutro}`}>
          Antes de pagar: para hacer la auditoría tu empresa necesita tener <b>sitio web e Instagram</b>.
        </p>
        <FormPago precio={precio} />
        <Link href="/" className={s.secundario}>
          <span aria-hidden="true">←</span> Volver a la página
        </Link>
      </div>
    </Marco>
  );
}
