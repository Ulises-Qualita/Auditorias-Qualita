import type { Metadata } from "next";
import Link from "next/link";

import { Correo, Identidad, Legal } from "../_components/Legal";

export const metadata: Metadata = {
  title: "Política de privacidad · Qualita Studio",
  robots: { index: false, follow: true },
};

/** Todo lo que dice tiene que seguir siendo cierto. Si se suma un proveedor, un
 *  dato al formulario o una herramienta de medición al sitio, cambia este
 *  texto (y el aviso corto de FormDiagnostico.tsx). */
export default function Privacidad() {
  return (
    <Legal claro="Política de" magenta="privacidad.">
      <p>
        Acá te contamos qué datos te pedimos para hacer la auditoría digital, para qué los usamos, quién más los procesa
        y cómo pedir que los corrijamos o los borremos.
      </p>

      <h2>1. Quién es responsable</h2>
      <Identidad />

      <h2>2. Qué datos guardamos</h2>
      <ul>
        <li>
          <b>De la compra:</b> tu email, el monto, el estado del pago y su número de operación. Los datos de tu tarjeta
          los cargás en Mercado Pago y nosotros no los recibimos.
        </li>
        <li>
          <b>De tu empresa:</b> nombre, sitio web, Instagram, qué vende, en qué zona, competidores y los rangos que
          elijas de facturación, inversión y equipo, entre otros datos del negocio.
        </li>
        <li>
          <b>Tuyos:</b> nombre, email, WhatsApp y rol en la empresa.
        </li>
        <li>
          <b>Del análisis:</b> lo que encontramos en fuentes públicas sobre tu empresa y tus competidores, y el informe.
        </li>
        <li>
          <b>De tu conexión:</b> para frenar envíos automáticos guardamos por unas 48 horas un código que sale de tu
          dirección IP, sin guardar la dirección.
          {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ? " También usamos la verificación de Cloudflare." : ""}
        </li>
      </ul>
      <p>
        El email hace falta para pagar y recibir el informe. Los campos marcados como opcionales podés dejarlos vacíos;
        sin los obligatorios no podemos hacer la auditoría. Si un dato es incorrecto, el informe puede salir mal.
      </p>

      <h2>3. Para qué los usamos</h2>
      <ul>
        <li>Cobrar la auditoría, generarla y mandarte el link.</li>
        <li>Responder tus consultas y contactarte por mail o WhatsApp sobre el informe.</li>
        <li>Cuidar el servicio: detectar fallas y abusos.</li>
      </ul>
      <p>No vendemos tus datos ni los cedemos para publicidad de otros.</p>

      <h2>4. Quién más los procesa</h2>
      <p>Trabajamos con proveedores que procesan datos para que el servicio funcione:</p>
      <ul>
        <li>
          <b>Mercado Pago:</b> el cobro.
        </li>
        <li>
          <b>Supabase:</b> la base de datos.
        </li>
        <li>
          <b>Vercel e Inngest:</b> el alojamiento del sitio y la ejecución del análisis.
        </li>
        <li>
          <b>Resend:</b> el envío de los mails.
        </li>
        <li>
          <b>Anthropic:</b> la inteligencia artificial que redacta el informe. Recibe los datos de la empresa, incluidos
          los rangos de facturación e inversión, y lo que encontramos en fuentes públicas, como las
          publicaciones de su Instagram.
        </li>
        <li>
          <b>Google, SerpApi y Apify:</b> las consultas sobre velocidad, buscador, anuncios, ficha e Instagram. Reciben el nombre o
          el sitio de la empresa y las búsquedas de su rubro.
        </li>
      </ul>
      <p>
        Al análisis no le pasamos tu nombre, tu email, tu WhatsApp ni tu rol. Algunos de estos proveedores guardan o
        procesan datos fuera de la Argentina, incluso en países como Estados Unidos. Al enviar el formulario aceptás esa
        transferencia, necesaria para darte el servicio. También podemos entregar datos si una autoridad competente lo
        exige.
      </p>

      <h2>5. Quién puede ver tu informe</h2>
      <p>
        El informe se abre con un link sin clave: lo ve quien tenga el link y el equipo de Qualita. Les pedimos a los
        buscadores que no lo muestren. La facturación y la inversión que declares no se escriben en el informe.
      </p>

      <h2>6. Cookies</h2>
      <p>
        Este sitio no usa cookies de publicidad ni de medición. Durante la compra, tu navegador guarda el link de pago
        para poder volver a abrirlo; se borra al cerrar la pestaña. Mercado Pago usa sus propias cookies en su sitio.
      </p>

      <h2>7. Cuánto tiempo y cómo los cuidamos</h2>
      <p>
        Guardamos los datos y el informe mientras hagan falta para darte el servicio y cumplir obligaciones legales, o
        hasta que nos pidas borrarlos. Viajan cifrados y solo accede el equipo de Qualita con su cuenta. Ningún sistema
        es infalible, pero trabajamos para reducir los riesgos.
      </p>

      <h2>8. Tus derechos</h2>
      <p>
        Podés pedir ver, corregir, actualizar o borrar tus datos, o que dejemos de contactarte, escribiendo a <Correo />.
        Para protegerte, podemos pedirte que confirmes que sos vos.
      </p>
      <p>
        El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma
        gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto, conforme lo
        establecido en el artículo 14, inciso 3 de la Ley N° 25.326. La Agencia de Acceso a la Información Pública, en su
        carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que
        interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de
        protección de datos personales.
      </p>

      <h2>9. Cambios</h2>
      <p>
        Si cambia algo de lo que dice esta página, la actualizamos junto con la fecha de arriba. Las condiciones de la
        compra están en los <Link href="/terminos">términos y condiciones</Link>.
      </p>
    </Legal>
  );
}
