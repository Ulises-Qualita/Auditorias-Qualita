import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";

import { direccionPublica } from "@/lib/consola/direccion";
import { ultimosPagos, type PagoFila } from "@/lib/consola/queries";
import { estadoPrueba } from "@/lib/lanzamiento/estado";
import { credencialesMP } from "@/lib/pagos/credenciales";
import { PRECIO_PRUEBA_ARS, PRECIO_TEXTO, textoPrecio } from "@/lib/pagos/precio";
import { CabeceraPagina, Panel, Vacio } from "../_components/ui";
import { BotonPrueba } from "./Controles";
import { CuentaMercadoPago } from "./CuentaMercadoPago";
import { TutorialMercadoPago } from "./Tutorial";

export const metadata: Metadata = {
  title: "Pagos — Consola Qualita",
  robots: { index: false, follow: false },
};

const fechaCorta = (iso: string, conHora = false) =>
  new Date(iso).toLocaleString("es-AR", {
    day: "numeric",
    month: "short",
    ...(conHora ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "America/Argentina/Buenos_Aires",
  });

export default async function PagosPage() {
  const [mp, direccion, prueba, pagos] = await Promise.all([
    credencialesMP(),
    direccionPublica(),
    estadoPrueba(),
    ultimosPagos(),
  ]);
  const urlAviso = `${direccion.base}/api/pagos/aviso`;
  const precioPrueba = textoPrecio(PRECIO_PRUEBA_ARS);
  const cuenta = mp.origen === "consola" && mp.cuenta ? mp.cuenta : null;
  const nombreCuenta = cuenta ? [cuenta.nickname, cuenta.email].filter(Boolean).join(" · ") || String(cuenta.id) : null;

  const estadoCuenta = !mp.accessToken
    ? { texto: "Sin cuenta", clase: "bg-warnbg text-warn", punto: "bg-warn" }
    : cuenta?.prueba
      ? { texto: "Credencial de prueba", clase: "bg-midbg text-mid", punto: "bg-mid" }
      : !mp.webhookSecret
        ? { texto: "Falta la clave de avisos", clase: "bg-midbg text-mid", punto: "bg-mid" }
        : { texto: "Conectada", clase: "bg-okbg text-ok", punto: "bg-ok" };

  return (
    <>
      <CabeceraPagina titulo="Pagos" desc="La cuenta de Mercado Pago que cobra, la compra de prueba y los últimos pagos." />

      <div className="grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-6">
        <Panel titulo="Cuenta de Mercado Pago que cobra" desc="La plata de cada auditoría va a esta cuenta.">
          <div className="mb-5 grid gap-3 rounded-campo border border-linea bg-bg p-4 text-[0.84rem] text-tinta">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[0.74rem] font-bold ${estadoCuenta.clase}`}>
                <span aria-hidden="true" className={`block size-[7px] rounded-full ${estadoCuenta.punto}`} />
                {estadoCuenta.texto}
              </span>
              {nombreCuenta ? <b className="min-w-0 font-semibold break-words text-navy">{nombreCuenta}</b> : null}
            </div>

            {cuenta ? (
              <p className="text-[0.8rem] text-tinta2">
                {mp.actualizado?.por ? `Cargada por ${mp.actualizado.por}` : "Cargada"}
                {mp.actualizado?.en ? ` el ${fechaCorta(mp.actualizado.en)}` : ""}.
                {cuenta.prueba ? " Con una credencial de prueba no se cobra de verdad." : ""}
              </p>
            ) : mp.origen === "entorno" ? (
              <p>
                Se usa la de MERCADOPAGO_ACCESS_TOKEN, en las variables del servidor. Al guardar una acá, pasa a mandar
                esta.
              </p>
            ) : (
              <p>Nadie puede pagar hasta que se cargue una.</p>
            )}

            {mp.ilegible ? (
              <p className="font-medium text-warn">
                Hay una cuenta guardada que ya no se puede leer (cambió la clave de Supabase). Volvé a cargarla.
              </p>
            ) : null}

            <div className="border-t border-linea pt-3">
              <p className="text-[0.74rem] font-bold tracking-[0.08em] text-tinta2 uppercase">Webhook (evento “Pagos”)</p>
              <p className="mt-1 rounded-[8px] border border-linea bg-white px-3 py-2 font-mono text-[0.8rem] break-all text-navy">
                {urlAviso}
              </p>
              {direccion.enLocal ? (
                <p className="mt-2 text-[0.8rem]">
                  Estás en la consola local: en Mercado Pago va la dirección de producción, no localhost.
                </p>
              ) : null}
              {direccion.appUrlDistinta ? (
                <p className="mt-2 text-[0.8rem] font-medium break-words text-warn">
                  En el servidor, APP_URL es {direccion.appUrlEnv ?? "nada"} y debería ser {direccion.base}: con eso se
                  arman los links de los mails y la vuelta desde Mercado Pago. Corregila en Vercel y hacé un redeploy.
                </p>
              ) : null}
            </div>
          </div>

          <TutorialMercadoPago urlAviso={urlAviso} abierto={!mp.accessToken} />
          <CuentaMercadoPago cargada={mp.origen === "consola"} tieneAvisos={!!mp.webhookSecret} />
          <p className="mt-4 text-[0.76rem] text-tinta2">
            Si cambiás de cuenta, los pagos que quedaron pendientes en la anterior ya no se pueden consultar desde acá.
          </p>
        </Panel>

        <Panel titulo={`Compra de prueba a ${precioPrueba}`}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 sm:max-w-[54ch]">
              <p className="text-[0.85rem] text-tinta">
                Con esto prendido, quien tenga sesión @qualita.studio paga {precioPrueba} en vez de {PRECIO_TEXTO} en
                /pagar. Es un cobro real: manda los mails y habilita una auditoría real, que gasta lo mismo que cualquier
                otra. Al resto de las personas no les cambia nada.
              </p>
              <p className={`mt-2 text-[0.8rem] font-semibold ${prueba.activa ? "text-mid" : "text-tinta2"}`}>
                {prueba.activa
                  ? `Prendida${prueba.por ? ` por ${prueba.por}` : ""}. Apagala cuando termines de probar.`
                  : "Apagada."}
              </p>
            </div>
            <BotonPrueba activa={prueba.activa} precio={precioPrueba} />
          </div>
        </Panel>

        <Panel titulo="Últimos pagos" desc="Los 20 más nuevos. Las devoluciones se hacen a mano en Mercado Pago.">
          {pagos === null ? (
            <Vacio>No se pudieron leer los pagos (¿falta correr docs/migracion-pagos.sql?).</Vacio>
          ) : pagos.length === 0 ? (
            <Vacio>Todavía no hay pagos.</Vacio>
          ) : (
            <TablaPagos pagos={pagos} />
          )}
        </Panel>
      </div>
    </>
  );
}

const ESTADO_PAGO: Record<string, { texto: string; clase: string }> = {
  pendiente: { texto: "Pendiente", clase: "bg-midbg text-mid" },
  pagado: { texto: "Pagado", clase: "bg-okbg text-ok" },
  devuelto: { texto: "Devuelto", clase: "bg-bg text-tinta" },
};

function TablaPagos({ pagos }: { pagos: PagoFila[] }) {
  return (
    <div className="-mx-6 overflow-x-auto px-6">
      <table className="w-full min-w-[560px] text-left text-[0.82rem]">
        <thead>
          <tr className="border-b border-linea text-[0.72rem] font-bold tracking-[0.06em] text-tinta2 uppercase">
            <th className="py-2 pr-3 font-bold">Fecha</th>
            <th className="py-2 pr-3 font-bold">Email</th>
            <th className="py-2 pr-3 text-right font-bold">Monto</th>
            <th className="py-2 pr-3 font-bold">Estado</th>
            <th className="py-2 font-bold">Auditoría</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-linea2">
          {pagos.map((p) => {
            const estado = ESTADO_PAGO[p.estado] ?? { texto: p.estado, clase: "bg-bg text-tinta" };
            const simulado = p.mp_payment_id?.startsWith("simulado-");
            return (
              <tr key={p.id} className="align-top">
                <td className="py-2.5 pr-3 whitespace-nowrap text-tinta">{fechaCorta(p.created_at, true)}</td>
                <td className="max-w-[220px] truncate py-2.5 pr-3 text-navy" title={p.email}>
                  {p.email}
                </td>
                <td className="py-2.5 pr-3 text-right whitespace-nowrap text-navy">
                  {textoPrecio(p.monto)}
                  {p.monto === PRECIO_PRUEBA_ARS ? <span className="block text-[0.7rem] text-tinta2">prueba</span> : null}
                </td>
                <td className="py-2.5 pr-3 whitespace-nowrap">
                  <span className={`rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold ${estado.clase}`}>{estado.texto}</span>
                  {simulado ? <span className="ml-1.5 text-[0.7rem] text-tinta2">simulado</span> : null}
                </td>
                <td className="py-2.5 whitespace-nowrap">
                  {p.diagnostic_id ? (
                    <Link
                      href={`/app/diagnosticos/${p.diagnostic_id}` as Route}
                      className="font-semibold text-magenta hover:underline"
                    >
                      Ver
                    </Link>
                  ) : (
                    <span className="text-tinta2">{p.estado === "pagado" ? "Sin completar" : "—"}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
