import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";

import { bloqueantes, type EstadoItem, type ItemLanzamiento } from "@/lib/lanzamiento/checklist";
import { estadoPublico } from "@/lib/lanzamiento/estado";
import { revisarLanzamiento } from "@/lib/lanzamiento/revisar";
import { CabeceraPagina } from "../_components/ui";
import { BotonPublico, TildeManual } from "./Controles";

export const metadata: Metadata = {
  title: "Lanzamiento — Consola Qualita",
  robots: { index: false, follow: false },
};

const GRUPOS: ItemLanzamiento["grupo"][] = ["Cobros", "Análisis", "Sitio y mails", "Legal y negocio"];

/** Lo que falta arriba; lo listo, al final y más tenue. */
const ORDEN: Record<EstadoItem, number> = { falta: 0, aviso: 1, manual: 2, ok: 3 };

const ESTILO: Record<EstadoItem, { color: string; d: string; etiqueta: string }> = {
  falta: { color: "var(--warn)", d: "M7 7l10 10M17 7 7 17", etiqueta: "Falta" },
  aviso: { color: "var(--mid)", d: "M12 7v6M12 16.5v.1", etiqueta: "Revisar" },
  manual: { color: "var(--tinta2)", d: "M8 12h8", etiqueta: "A mano" },
  ok: { color: "var(--ok)", d: "m6 12.5 4 4 8-9", etiqueta: "Listo" },
};

export default async function LanzamientoPage() {
  const [{ items }, publico] = await Promise.all([revisarLanzamiento(), estadoPublico()]);
  const faltan = bloqueantes(items);
  const cuenta = (estado: EstadoItem) => items.filter((i) => i.estado === estado).length;
  const fecha = publico.en
    ? new Date(publico.en).toLocaleString("es-AR", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Argentina/Buenos_Aires",
      })
    : null;

  return (
    <>
      <CabeceraPagina titulo="Lanzamiento" desc="Lo que falta para abrir la venta al público, y el botón para abrirla." />

      <div className="grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-6">
        {/* Estado de la venta */}
        <section className="overflow-hidden rounded-card border border-linea bg-card shadow-qualita">
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <span
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[0.74rem] font-bold ${
                  publico.abierto ? "bg-okbg text-ok" : "bg-bg text-tinta"
                }`}
              >
                <span aria-hidden="true" className={`block size-[7px] rounded-full ${publico.abierto ? "bg-ok" : "bg-tinta2"}`} />
                {publico.abierto ? "Venta abierta" : "Venta cerrada"}
              </span>
              <p className="mt-2.5 text-[0.88rem] text-tinta">
                {publico.abierto
                  ? "Cualquiera puede pagar una auditoría desde la landing."
                  : "La landing se ve, pero no deja comprar. El equipo con sesión sí puede, para probar."}
              </p>
              {publico.por && fecha ? (
                <p className="mt-1 text-[0.76rem] text-tinta2">
                  Último cambio: {publico.por} · {fecha}
                </p>
              ) : null}
            </div>
            <BotonPublico abierto={publico.abierto} bloqueado={faltan.length > 0} />
          </div>

          <dl className="grid grid-cols-2 gap-px border-t border-linea bg-linea sm:grid-cols-4">
            {(["falta", "aviso", "manual", "ok"] as const).map((estado) => (
              <div key={estado} className="bg-card px-6 py-4">
                <dt className="flex items-center gap-2 text-[0.76rem] font-semibold text-tinta">
                  <span aria-hidden="true" className="block size-2 rounded-full" style={{ background: ESTILO[estado].color }} />
                  {estado === "falta" ? "Falta" : estado === "aviso" ? "Para revisar" : estado === "manual" ? "A tildar a mano" : "Listo"}
                </dt>
                <dd className="mt-1 font-display text-[1.6rem] leading-none font-semibold text-navy">{cuenta(estado)}</dd>
              </div>
            ))}
          </dl>

          {!publico.abierto && faltan.length > 0 ? (
            <div className="border-t border-linea bg-warnbg/50 px-6 py-4">
              <p className="text-[0.8rem] font-semibold text-warn">Para poder abrir falta:</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {faltan.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className="inline-block rounded-full border border-warn/30 bg-white px-3 py-1 text-[0.78rem] font-semibold text-warn hover:border-warn"
                    >
                      {item.titulo}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        {GRUPOS.map((grupo) => {
          const delGrupo = items
            .filter((i) => i.grupo === grupo)
            .sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado]);
          if (delGrupo.length === 0) return null;
          const listos = delGrupo.filter((i) => i.estado === "ok").length;
          return (
            <section key={grupo} className="overflow-hidden rounded-card border border-linea bg-card shadow-qualita">
              <header className="flex items-center justify-between gap-3 border-b border-linea px-6 py-4">
                <h2 className="font-sans text-[1rem] font-bold text-navy">{grupo}</h2>
                <span className="text-[0.78rem] font-semibold whitespace-nowrap text-tinta2">
                  {listos} de {delGrupo.length} listos
                </span>
              </header>
              <ul className="divide-y divide-linea2">
                {delGrupo.map((item) => (
                  <Item key={item.id} item={item} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

function Item({ item }: { item: ItemLanzamiento }) {
  const estilo = ESTILO[item.estado];
  const listo = item.estado === "ok";
  return (
    <li id={item.id} className="grid scroll-mt-6 grid-cols-[24px_minmax(0,1fr)] gap-3 px-6 py-4">
      <span
        aria-label={estilo.etiqueta}
        className="mt-px flex size-6 items-center justify-center rounded-full border"
        style={{ borderColor: estilo.color, color: estilo.color }}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={estilo.d} />
        </svg>
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <b className={`text-[0.92rem] font-semibold ${listo ? "text-tinta" : "text-navy"}`}>{item.titulo}</b>
          {item.bloquea && item.estado === "falta" ? (
            <span className="rounded-full bg-warnbg px-2 py-0.5 text-[0.66rem] font-bold whitespace-nowrap text-warn">
              Impide abrir
            </span>
          ) : null}
        </div>
        <p className={`mt-1 text-[0.82rem] leading-relaxed [overflow-wrap:anywhere] ${listo ? "text-tinta2" : "text-tinta"}`}>
          {item.detalle}
        </p>
        {item.enlace || item.hecho !== undefined ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
            {item.hecho !== undefined ? <TildeManual id={item.id} hecho={item.hecho} /> : null}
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
          </div>
        ) : null}
      </div>
    </li>
  );
}
