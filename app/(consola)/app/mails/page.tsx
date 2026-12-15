import type { Metadata } from "next";

import { exigirEquipo } from "@/lib/consola/sesion";
import { configuracionFaltante } from "@/lib/email/informeListo";
import { CabeceraPagina, Panel } from "../_components/ui";
import { FormPrueba } from "./FormPrueba";

export const metadata: Metadata = {
  title: "Prueba de mails — Consola Qualita",
  robots: { index: false, follow: false },
};

const VARIABLES = [
  ["RESEND_API_KEY", "La API key de Resend."],
  ["EMAIL_FROM", "El remitente, con un dominio verificado en Resend."],
  ["APP_URL", "La URL pública de la app, para armar el link del informe."],
] as const;

export default async function MailsPage() {
  const { email } = await exigirEquipo();
  const faltan = configuracionFaltante();

  return (
    <>
      <CabeceraPagina
        titulo="Prueba de mails"
        desc="Mandá el mail de “tu diagnóstico está listo” con una auditoría ficticia, para ver cómo llega."
      />

      <div className="grid max-w-3xl gap-5">
        <Panel
          titulo="Enviar un mail de prueba"
          desc="Es el mismo mail que recibe un cliente, con el asunto marcado como [Prueba]. El link abre el informe de una empresa inventada (Metalúrgica Ejemplo): no crea leads ni llama a Claude."
        >
          <FormPrueba sugerido={email} deshabilitado={faltan.length > 0} />
        </Panel>

        <Panel titulo="Configuración del envío" desc="Las variables de entorno que usa el mail. No se muestran sus valores.">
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
