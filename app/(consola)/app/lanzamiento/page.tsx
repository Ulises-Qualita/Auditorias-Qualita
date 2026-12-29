import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";

import { bloqueantes, type ItemLanzamiento } from "@/lib/lanzamiento/checklist";
import { estadoPrueba, estadoPublico } from "@/lib/lanzamiento/estado";
import { PRECIO_PRUEBA_ARS, PRECIO_TEXTO, textoPrecio } from "@/lib/pagos/precio";
import { revisarLanzamiento } from "@/lib/lanzamiento/revisar";
import { CabeceraPagina, Panel } from "../_components/ui";
import { BotonPrueba, BotonPublico, TildeManual } from "./Controles";

export const metadata: Metadata = {
  title: "Lanzamiento — Consola Qualita",
  robots: { index: false, follow: false },
};

const GRUPOS: ItemLanzamiento["grupo"][] = ["Cobros", "Análisis", "Sitio y mails", "Legal y negocio"];

export default async function LanzamientoPage() {
  const [{ items }, publico, prueba] = await Promise.all([revisarLanzamiento(), estadoPublico(), estadoPrueba()]);
  const precioPrueba = textoPrecio(PRECIO_PRUEBA_ARS);
  const faltan = bloqueantes(items);
  const pendientes = items.filter((i) => i.estado !== "ok").length;
  const fecha = publico.en
    ? new Date(publico.en).toLocaleString("es-AR", {
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Argentina/Buenos_Aires",
      })
    : null;

  return (
    <>
      <CabeceraPagina titulo="Lanzamiento" desc="Lo que falta para abrir la venta al público, y el botón para abrirla." />

      <div className="grid max-w-4xl gap-6">
        <section className="rounded-card border border-linea bg-card p-6 shadow-qualita">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-[52ch]">
              <span
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[0.74rem] font-bold ${
                  publico.abierto ? "bg-okbg text-ok" : "bg-bg text-tinta"
                }`}
              >
                <span aria-hidden="true" className={`block size-[7px] rounded-full ${publico.abierto ? "bg-ok" : "bg-tinta2"}`} />
                {publico.abierto ? "Abierto al público" : "Cerrado al público"}
              </span>
              <p className="mt-3 text-[0.88rem] text-tinta">
                {publico.abierto
                  ? "Cualquiera puede pagar una auditoría desde la landing."
                  : "La landing se ve, pero sus botones avisan que todavía no abrimos y /pagar no deja comprar. Con tu sesión de la consola sí podés comprar, para probar."}
              </p>
              {publico.por && fecha ? (
                <p className="mt-1 text-[0.76rem] text-tinta2">
                  Último cambio: {publico.por}, {fecha}.
                </p>
              ) : null}
            </div>
            <BotonPublico abierto={publico.abierto} faltan={faltan.map((i) => i.titulo)} />
          </div>
        </section>

        <section className="rounded-card border border-linea bg-card p-6 shadow-qualita">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-[56ch]">
              <h3 className="font-sans text-[1rem] font-bold text-navy">Compra de prueba a {precioPrueba}</h3>
              <p className="mt-1 text-[0.85rem] text-tinta">
                Para probar el recorrido completo con plata de verdad: con esto prendido, quien tenga sesión con una
                cuenta @qualita.studio paga {precioPrueba} en vez de {PRECIO_TEXTO} en /pagar. Es un cobro real a la
                cuenta de Mercado Pago cargada, manda los mails y habilita una auditoría real, que gasta lo mismo que
                cualquier otra. Al resto de las personas no les cambia nada.
              </p>
              <p className={`mt-2 text-[0.8rem] font-medium ${prueba.activa ? "text-mid" : "text-tinta2"}`}>
                {prueba.activa
                  ? `Prendida${prueba.por ? ` por ${prueba.por}` : ""}. Apagala cuando termines de probar.`
                  : "Apagada."}
              </p>
            </div>
            <BotonPrueba activa={prueba.activa} precio={precioPrueba} />
          </div>
        </section>

        <p className="text-[0.85rem] text-tinta">
          {pendientes === 0
            ? "Está todo listo."
            : `${pendientes} ${pendientes === 1 ? "cosa pendiente" : "cosas pendientes"}${
                faltan.length ? `; ${faltan.length} ${faltan.length === 1 ? "impide" : "impiden"} abrir` : ""
              }. Lo marcado “Se revisa a mano” no lo puede comprobar la app: tildalo cuando esté hecho.`}
        </p>

        {GRUPOS.map((grupo) => {
          const delGrupo = items.filter((i) => i.grupo === grupo);
          if (delGrupo.length === 0) return null;
          return (
            <Panel key={grupo} titulo={grupo}>
              <ul className="divide-y divide-linea2">
                {delGrupo.map((item) => (
                  <li key={item.id} className="flex gap-3 py-3.5 first:pt-0 last:pb-0">
                    <Marca estado={item.estado} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <b className="font-semibold text-navy">{item.titulo}</b>
                        {item.bloquea && item.estado === "falta" ? (
                          <span className="rounded-full bg-warnbg px-2 py-0.5 text-[0.66rem] font-bold text-warn">Impide abrir</span>
                        ) : null}
                        {item.estado === "manual" ? (
                          <span className="rounded-full bg-bg px-2 py-0.5 text-[0.66rem] font-bold text-tinta">Se revisa a mano</span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[0.82rem] break-words text-tinta">{item.detalle}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-4">
                        {item.enlace ? (
                          item.enlace.externo ? (
                            <a
                              href={item.enlace.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[0.8rem] font-semibold text-magenta hover:underline"
                            >
                              {item.enlace.texto} ↗
                            </a>
                          ) : (
                            <Link href={item.enlace.href as Route} className="text-[0.8rem] font-semibold text-magenta hover:underline">
                              {item.enlace.texto}
                            </Link>
                          )
                        ) : null}
                        {item.hecho !== undefined ? <TildeManual id={item.id} hecho={item.hecho} /> : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          );
        })}
      </div>
    </>
  );
}

function Marca({ estado }: { estado: ItemLanzamiento["estado"] }) {
  const estilo = {
    ok: { color: "var(--ok)", d: "m6 12.5 4 4 8-9" },
    falta: { color: "var(--warn)", d: "M7 7l10 10M17 7 7 17" },
    aviso: { color: "var(--mid)", d: "M12 7v6M12 16.5v.1" },
    manual: { color: "var(--tinta2)", d: "M8 12h8" },
  }[estado];
  return (
    <span
      aria-label={{ ok: "Listo", falta: "Falta", aviso: "Revisar", manual: "Se revisa a mano" }[estado]}
      className="mt-0.5 flex size-6 flex-none items-center justify-center rounded-full border"
      style={{ borderColor: estilo.color, color: estilo.color }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={estilo.d} />
      </svg>
    </span>
  );
}
