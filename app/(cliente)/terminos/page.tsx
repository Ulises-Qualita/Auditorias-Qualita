import type { Metadata } from "next";
import Link from "next/link";

import { Correo, Identidad, Legal } from "../_components/Legal";

export const metadata: Metadata = {
  title: "Términos y condiciones · Qualita Studio",
  robots: { index: false, follow: true },
};

/** Todo lo que dice tiene que seguir siendo cierto: si cambia el servicio, el
 *  pago o qué pasa cuando un análisis falla, cambia este texto. */
export default function Terminos() {
  return (
    <Legal claro="Términos y" magenta="condiciones.">
      <p>
        Estos términos explican qué comprás cuando pedís la auditoría digital de Qualita Studio, cómo la recibís y qué
        pasa si algo sale mal. Al pagar, los aceptás.
      </p>

      <h2>1. Quiénes somos</h2>
      <Identidad />

      <h2>2. Qué es la auditoría</h2>
      <p>
        Es un informe digital sobre la presencia online de una empresa: su sitio web, cómo aparece en Google, su
        publicidad en Google y Meta, sus redes, su medición y una comparación con hasta tres competidores.
      </p>
      <ul>
        <li>Se hace con información pública. No pedimos contraseñas ni accesos a tus cuentas.</li>
        <li>
          La generan herramientas automáticas, incluida inteligencia artificial, y se entrega sin que una persona la
          revise antes.
        </li>
        <li>Lo que no se puede comprobar desde afuera se marca en el informe como “a validar”.</li>
        <li>Muestra la situación del día en que se hizo. Los sitios, los buscadores y los anuncios cambian.</li>
      </ul>

      <h2>3. Precio y pago</h2>
      <p>
        El precio es el que figura en la página, en pesos argentinos, al momento de pagar. Es un pago único, sin
        suscripción, y vale por una auditoría de una empresa. Se cobra por Mercado Pago: los datos de tu tarjeta los
        cargás ahí y nosotros no los vemos. Las cuotas y su costo son los que te muestra Mercado Pago antes de confirmar.
      </p>

      <h2>4. Cómo la recibís</h2>
      <ul>
        <li>Cuando se acredita el pago, completás un formulario con los datos de tu empresa. También te mandamos el link por mail.</li>
        <li>
          Con el formulario enviado, la auditoría suele estar lista en 15 a 20 minutos. Es un tiempo estimado: puede
          tardar más si un sitio o un servicio externo no responde.
        </li>
        <li>La ves en un link que te llega por mail.</li>
      </ul>
      <p>
        <b>El link no tiene clave.</b> Quien lo tenga puede ver el informe, así que compartilo solo con quien quieras que
        lo lea.
      </p>

      <h2>5. Si la auditoría no se puede generar</h2>
      <p>
        Si el análisis falla, lo volvemos a intentar. Si aun así no podemos entregarte el informe, te devolvemos lo que
        pagaste.
      </p>

      <h2>6. Lo que nos toca a cada uno</h2>
      <p>De tu lado, te pedimos que:</p>
      <ul>
        <li>cargues datos verdaderos y un mail al que tengas acceso;</li>
        <li>pidas la auditoría de una empresa tuya o que te haya autorizado;</li>
        <li>no uses el servicio para dañar a otros ni para sobrecargar el sitio.</li>
      </ul>
      <p>
        De nuestro lado, hacemos el análisis con cuidado y con las fuentes disponibles. El informe es una orientación
        para decidir: no garantiza ventas, posiciones en Google ni resultados de publicidad. Nada de esto limita los
        derechos que la ley les da a los consumidores.
      </p>

      <h2>7. Uso del informe</h2>
      <p>
        El informe es para tu empresa: podés usarlo, compartirlo con tu equipo y dárselo a quien trabaje con vos. No se
        puede revender ni publicar como propio. El diseño, los textos del sitio y el método son de Qualita Studio. Las
        marcas de terceros que aparecen son de sus dueños.
      </p>
      <p>
        La auditoría no te obliga a contratar nada más. Si después contratás el Método Qualita, te descontamos lo que
        pagaste por ella.
      </p>

      <h2>8. Tus datos</h2>
      <p>
        Cómo los usamos está en la <Link href="/privacidad">política de privacidad</Link>.
      </p>

      <h2>9. Cambios y ley aplicable</h2>
      <p>
        Podemos actualizar estos términos. A cada compra se le aplican los que estaban publicados ese día. Rigen las
        leyes de la República Argentina y los tribunales que correspondan según esas leyes. Si sos consumidor, también
        podés reclamar ante Defensa del Consumidor.
      </p>
    </Legal>
  );
}
