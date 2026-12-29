import type { Metadata } from "next";

import { analysisMode } from "@/lib/analysis/analyze";
import { modeloDeAnalisis } from "@/lib/analysis/modelo";
import { credencialesMP } from "@/lib/pagos/credenciales";
import { createServerSupabase } from "@/lib/supabase/server";
import { CabeceraPagina, Panel } from "../_components/ui";
import { CuentaMercadoPago } from "./CuentaMercadoPago";
import { SelectorModelo } from "./SelectorModelo";

export const metadata: Metadata = {
  title: "Configuración — Consola Qualita",
  robots: { index: false, follow: false },
};

export default async function ConfiguracionPage() {
  const supabase = await createServerSupabase();
  const { modelo, origen } = await modeloDeAnalisis(supabase);
  const mock = analysisMode() === "mock";
  const mp = await credencialesMP();
  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "") || "<dirección pública>";
  const fecha = mp.actualizado?.en
    ? new Date(mp.actualizado.en).toLocaleDateString("es-AR", { day: "numeric", month: "long", timeZone: "America/Argentina/Buenos_Aires" })
    : null;

  return (
    <>
      <CabeceraPagina titulo="Configuración" desc="Cuenta, equipo y parámetros del método." />

      <div className="grid max-w-3xl gap-6">
        <Panel
          titulo="Cuenta de Mercado Pago que cobra"
          desc="La plata de cada auditoría va a esta cuenta. Las claves salen de Mercado Pago → Tus integraciones → tu aplicación → Credenciales de producción."
        >
          <div className="mb-5 rounded-campo border border-linea bg-bg px-4 py-3 text-[0.82rem] text-tinta">
            {mp.origen === "consola" && mp.cuenta ? (
              <p>
                Cobra <b className="font-semibold text-navy">{[mp.cuenta.nickname, mp.cuenta.email].filter(Boolean).join(" · ") || mp.cuenta.id}</b>
                {mp.cuenta.prueba ? " (credencial de prueba: no cobra de verdad)" : ""}
                {mp.actualizado?.por ? `, cargada por ${mp.actualizado.por}` : ""}
                {fecha ? ` el ${fecha}` : ""}.
                {mp.webhookSecret ? "" : " Falta la clave de los avisos."}
              </p>
            ) : mp.origen === "entorno" ? (
              <p>
                Hoy se usa la de MERCADOPAGO_ACCESS_TOKEN, en las variables del servidor. Al guardar una acá,
                pasa a mandar esta.
              </p>
            ) : (
              <p className="font-medium text-warn">No hay ninguna cuenta cargada: nadie puede pagar.</p>
            )}
            {mp.ilegible ? (
              <p className="mt-2 font-medium text-warn">
                Hay una cuenta guardada que ya no se puede leer (cambió la clave de Supabase). Volvé a cargarla.
              </p>
            ) : null}
            <p className="mt-2">
              Webhook en Mercado Pago: <span className="font-mono text-navy">{appUrl}/api/pagos/aviso</span>, evento
              “Pagos”. La clave secreta que muestra ahí va en el segundo campo.
            </p>
          </div>
          <TutorialMercadoPago urlAviso={`${appUrl}/api/pagos/aviso`} abierto={mp.origen === null} />
          <CuentaMercadoPago cargada={mp.origen === "consola"} tieneAvisos={!!mp.webhookSecret} />
          <p className="mt-4 text-[0.76rem] text-tinta2">
            Si cambiás de cuenta, los pagos que quedaron pendientes en la anterior ya no se pueden consultar desde acá.
          </p>
        </Panel>

        <Panel
          titulo="Modelo de análisis"
          desc="El modelo de Claude que interpreta los hechos del sitio. Aplica a las auditorías que arranquen después de guardar."
        >
          {mock ? (
            <p className="mb-4 rounded-campo border border-warn/25 bg-warnbg px-3 py-2 text-[0.8rem] font-medium text-warn">
              ANALYSIS_MODE está en mock: los análisis no llaman a Claude y este ajuste no tiene
              efecto hasta pasarlo a live.
            </p>
          ) : null}

          {origen === "entorno" ? (
            <p className="mb-4 text-[0.8rem] text-tinta">
              Hoy se usa <span className="font-semibold text-navy">{modelo}</span>, tomado de
              ANTHROPIC_MODEL. Al guardar un modelo acá, pasa a mandar este.
            </p>
          ) : null}

          <SelectorModelo actual={origen === "consola" ? modelo : null} />
        </Panel>
      </div>
    </>
  );
}

/** Paso a paso para sacar las dos claves del panel de Mercado Pago. Los
 *  nombres de los menús son los del panel de desarrolladores; si Mercado Pago
 *  los cambia, la idea es la misma. */
function TutorialMercadoPago({ urlAviso, abierto }: { urlAviso: string; abierto: boolean }) {
  const pasos: Array<{ titulo: string; texto: React.ReactNode }> = [
    {
      titulo: "Entrá con la cuenta que va a cobrar",
      texto: (
        <>
          Abrí{" "}
          <a
            href="https://www.mercadopago.com.ar/developers/panel/app"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-magenta hover:underline"
          >
            Mercado Pago Developers → Tus integraciones ↗
          </a>{" "}
          e iniciá sesión con la cuenta donde querés recibir la plata (la de la empresa, no una personal).
        </>
      ),
    },
    {
      titulo: "Creá una aplicación",
      texto:
        "“Crear aplicación”: un nombre (por ejemplo, Auditoría Qualita), tipo de solución “Pagos online”, ¿usás una plataforma de e-commerce? “No”, y el producto “Checkout Pro”. Aceptá y creala.",
    },
    {
      titulo: "Activá las credenciales de producción",
      texto:
        "Dentro de la aplicación: “Credenciales de producción”. La primera vez te pide el rubro y el sitio web (poné la dirección pública de la auditoría). Al activarlas aparece el Access Token: empieza con APP_USR-. Copialo. No uses las “Credenciales de prueba”: esas no cobran.",
    },
    {
      titulo: "Configurá el aviso de pagos (webhook)",
      texto: (
        <>
          En la misma aplicación: “Webhooks” → “Configurar notificaciones”. En “Modo productivo” pegá{" "}
          <span className="font-mono break-all text-navy">{urlAviso}</span>, marcá el evento “Pagos” y guardá.
          Después tocá “Clave secreta” para verla y copiala.
        </>
      ),
    },
    {
      titulo: "Pegá las dos claves acá abajo",
      texto:
        "El Access Token en el primer campo y la clave secreta en el segundo, y “Comprobar y guardar”. La consola le pregunta a Mercado Pago de quién es la cuenta y te la muestra: confirmá que sea la correcta.",
    },
    {
      titulo: "Probá con una compra real",
      texto:
        "En Lanzamiento, habilitá la compra de prueba y pagá desde /pagar con tu sesión. Si el pago se acredita solo y te llega el mail con el formulario, está todo conectado.",
    },
  ];

  return (
    <details open={abierto} className="group mb-5 rounded-campo border border-linea">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[0.86rem] font-semibold text-navy">
        Cómo conseguir las claves, paso a paso
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-tinta transition group-open:rotate-180" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <ol className="grid gap-3 border-t border-linea2 px-4 py-4">
        {pasos.map((paso, i) => (
          <li key={paso.titulo} className="flex gap-3">
            <span className="flex size-6 flex-none items-center justify-center rounded-full border border-magenta text-[0.74rem] font-bold text-magenta">
              {i + 1}
            </span>
            <div>
              <b className="text-[0.86rem] font-semibold text-navy">{paso.titulo}</b>
              <p className="mt-0.5 text-[0.82rem] text-tinta">{paso.texto}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="border-t border-linea2 px-4 py-3 text-[0.76rem] text-tinta2">
        El Access Token permite cobrar y devolver con esa cuenta: no lo mandes por mail ni por chat. Si se filtra, en
        Mercado Pago se puede renovar desde la misma pantalla de credenciales, y después hay que cargar el nuevo acá.
      </p>
    </details>
  );
}
