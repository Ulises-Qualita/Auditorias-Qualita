import type { Metadata } from "next";
import { Suspense } from "react";

import { exigirEquipo } from "@/lib/consola/sesion";
import { configuracion, configuracionFaltante } from "@/lib/email/informeListo";
import { firmaGuardada, textosDe } from "@/lib/email/guardados";
import { datosDeEjemplo } from "@/lib/email/prueba";
import { dominioDeEnvio } from "@/lib/email/registros";
import { CabeceraPagina, Panel } from "../_components/ui";
import { BotonRevisar } from "./BotonRevisar";
import { FormPrueba } from "./FormPrueba";
import { RegistrosDominio } from "./RegistrosDominio";

export const metadata: Metadata = {
  title: "Prueba de mails — Consola Qualita",
  robots: { index: false, follow: false },
};

const VARIABLES = [
  ["RESEND_API_KEY", "La API key de Resend."],
  ["EMAIL_FROM", "El remitente, con un dominio verificado en Resend."],
  ["APP_URL", "La URL pública de la app, para armar los links."],
] as const;

export default async function MailsPage() {
  const { email } = await exigirEquipo();
  const faltan = configuracionFaltante();
  const dominio = dominioDeEnvio();
  const { remitente, appUrl } = configuracion();
  const [pago, informe, firma] = await Promise.all([textosDe("pago"), textosDe("informe"), firmaGuardada()]);

  return (
    <>
      <CabeceraPagina
        titulo="Prueba de mails"
        desc="Mirá, editá y probá todos los mails del flujo, desde el pago hasta el informe."
      />

      <div className="grid grid-cols-1 gap-5">
        <Panel
          titulo="Mails del flujo"
          desc="Lo que guardes acá es lo que reciben los clientes. La vista previa y las pruebas usan los datos de una empresa inventada: no crean leads ni gastan nada."
        >
          <FormPrueba
            datos={datosDeEjemplo()}
            textosGuardados={{ pago, informe }}
            firmaGuardada={firma}
            sugerido={email}
            remitente={remitente}
            imagenesVisibles={appUrl.startsWith("https://")}
            deshabilitado={faltan.length > 0}
          />
        </Panel>

        <Panel
          titulo="Registros del dominio"
          desc="Lo que está publicado en el DNS del dominio que manda los mails. Sin estos registros, pueden ir a spam."
          extra={dominio ? <BotonRevisar /> : null}
        >
          {dominio ? (
            <>
              <Suspense fallback={<p className="text-[0.85rem] text-tinta">Consultando el DNS…</p>}>
                <RegistrosDominio dominio={dominio} />
              </Suspense>
              <p className="mt-4 text-[0.8rem] text-tinta">
                Un cambio en el DNS puede tardar en verse. Acá se comprueba que cada registro exista: que el
                valor sea el de tu cuenta lo confirma Resend, en Domains, con el estado Verified.
              </p>
            </>
          ) : (
            <p className="text-[0.85rem] text-tinta">Cargá EMAIL_FROM para saber qué dominio revisar.</p>
          )}
        </Panel>

        <Panel titulo="Configuración del envío" desc="Las variables de entorno que usan los mails. No se muestran sus valores.">
          <ul className="grid gap-2">
            {VARIABLES.map(([nombre, desc]) => {
              const falta = faltan.includes(nombre);
              return (
                <li key={nombre} className="flex items-start justify-between gap-4 rounded-campo border border-linea px-3 py-2.5">
                  <span>
                    <span className="block font-mono text-[0.8rem] font-semibold text-navy">{nombre}</span>
                    <span className="block text-[0.78rem] text-tinta">{desc}</span>
                  </span>
                  <span
                    className={`flex-none rounded-full px-2 py-0.5 text-[0.68rem] font-bold ${
                      falta ? "bg-warnbg text-warn" : "bg-okbg text-ok"
                    }`}
                  >
                    {falta ? "Falta" : "Cargada"}
                  </span>
                </li>
              );
            })}
          </ul>
          {faltan.length > 0 ? (
            <p className="mt-4 text-[0.8rem] text-tinta">
              Cargalas en <span className="font-mono">.env.local</span> (o en Vercel) y reiniciá el
              servidor. Para probar sin dominio verificado, Resend acepta{" "}
              <span className="font-mono">onboarding@resend.dev</span> como remitente, pero solo
              manda al email dueño de la cuenta de Resend.
            </p>
          ) : null}
        </Panel>
      </div>
    </>
  );
}
