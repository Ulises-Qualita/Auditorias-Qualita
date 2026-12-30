import type { Metadata } from "next";
import Link from "next/link";

import { fechaRelativa } from "@/lib/consola/leads";
import { listarAuditoriasPagas, type AuditoriaPaga } from "@/lib/consola/queries";
import { PRECIO_PRUEBA_ARS, textoPrecio } from "@/lib/pagos/precio";
import { FaviconEmpresa } from "../_components/FaviconEmpresa";
import { BarraScore, CabeceraPagina, PillAnalisis, PillLead, Vacio } from "../_components/ui";

/** Las auditorías de los clientes que pagaron: quién es, qué cargó en el
 *  formulario, cómo salió la auditoría y el pago. Solo lectura; el detalle de
 *  cada una (y el estado del lead) se cambia en /app/diagnosticos/[id]. */

export const metadata: Metadata = {
  title: "Auditorías pagas — Consola Qualita",
  robots: { index: false, follow: false },
};

const ESTADO_PAGO: Record<string, { texto: string; clase: string }> = {
  pagado: { texto: "Pagado", clase: "bg-okbg text-ok" },
  devuelto: { texto: "Devuelto", clase: "bg-bg text-tinta" },
};

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Argentina/Buenos_Aires" });

export default async function AuditoriasPagasPage() {
  const filas = await listarAuditoriasPagas();
  const reales = filas?.filter((f) => !f.simulado && f.monto !== PRECIO_PRUEBA_ARS && f.estadoPago === "pagado") ?? [];
  const cobrado = reales.reduce((s, f) => s + f.monto, 0);
  const sinForm = filas?.filter((f) => !f.diagnostico && f.estadoPago === "pagado").length ?? 0;

  return (
    <>
      <CabeceraPagina
        titulo="Auditorías pagas"
        desc="Los clientes que pagaron la auditoría: lo que cargaron en el formulario, el resultado y el pago."
      />

      {filas === null ? (
        <Vacio>No se pudieron leer los pagos (¿falta correr docs/migracion-pagos.sql?).</Vacio>
      ) : filas.length === 0 ? (
        <Vacio>Todavía no pagó nadie.</Vacio>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-[0.84rem] text-tinta">
            <span>
              <b className="font-semibold text-navy">{reales.length}</b> {reales.length === 1 ? "pago real" : "pagos reales"} ·{" "}
              <b className="font-semibold text-navy">{textoPrecio(cobrado)}</b> cobrados
            </span>
            {sinForm > 0 ? (
              <span className="font-medium text-mid">
                {sinForm} {sinForm === 1 ? "pagó y no completó" : "pagaron y no completaron"} el formulario
              </span>
            ) : null}
          </div>

          <div className="overflow-x-auto rounded-card border border-linea bg-card shadow-qualita">
            <table className="w-full min-w-[1100px] border-collapse">
              <thead>
                <tr>
                  {["Empresa", "Contacto", "Su negocio", "Resultado", "Pago", "Lead"].map((th) => (
                    <th
                      key={th}
                      scope="col"
                      className="border-b border-linea bg-bg px-4 py-3.5 text-left text-[0.7rem] font-bold tracking-[0.05em] whitespace-nowrap text-tinta2 uppercase"
                    >
                      {th}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((fila) => (
                  <Fila key={fila.pagoId} fila={fila} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[0.78rem] text-tinta2">
            {filas.length} {filas.length === 1 ? "pago" : "pagos"} · más reciente primero. Los de prueba y los simulados
            no suman en el total cobrado.
          </p>
        </>
      )}
    </>
  );
}

function Fila({ fila }: { fila: AuditoriaPaga }) {
  const { empresa, diagnostico } = fila;
  const nombre = empresa?.name ?? "Sin completar el formulario";
  const perfil = empresa?.perfil;
  const negocio = [
    ["Vende", empresa?.industry],
    ["Zona", perfil?.zona],
    ["Factura", perfil?.facturacion],
    ["Equipo", perfil?.equipo],
    ["Cierre", perfil?.cierre],
    ["Invierte", perfil?.inversion],
    ["Instagram", perfil?.red],
  ].filter((par): par is [string, string] => !!par[1]);
  const estado = ESTADO_PAGO[fila.estadoPago] ?? { texto: fila.estadoPago, clase: "bg-bg text-tinta" };
  const email = empresa?.contact_email ?? fila.email;

  return (
    <tr className={`relative border-b border-linea2 align-top last:border-none ${diagnostico ? "hover:bg-[#faf9fe]" : ""}`}>
      <td className="px-4 py-3.5">
        {diagnostico ? (
          <Link href={`/app/diagnosticos/${diagnostico.id}`} className="flex items-center gap-3 after:absolute after:inset-0">
            <FaviconEmpresa website={empresa?.website ?? null} nombre={nombre} />
            <span className="min-w-0">
              <span className="block font-semibold text-navy">{nombre}</span>
              {empresa?.website ? (
                <span className="block max-w-[200px] truncate text-[0.76rem] text-tinta2">
                  {empresa.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                </span>
              ) : null}
              {empresa?.province ? <span className="block text-[0.76rem] text-tinta2">{empresa.province}</span> : null}
            </span>
          </Link>
        ) : (
          <span className="block text-[0.88rem] font-semibold text-mid">{nombre}</span>
        )}
      </td>

      <td className="px-4 py-3.5 text-[0.82rem]">
        {empresa?.contact_name ? <span className="block font-semibold text-navy">{empresa.contact_name}</span> : null}
        {empresa?.contact_rol ? <span className="block text-tinta2">{empresa.contact_rol}</span> : null}
        <a href={`mailto:${email}`} className="relative z-10 block text-tinta2 hover:text-magenta">
          {email}
        </a>
        {empresa?.contact_whatsapp ? (
          <a
            href={`https://wa.me/${empresa.contact_whatsapp.replace(/\D/g, "")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="relative z-10 block text-tinta2 hover:text-magenta"
          >
            {empresa.contact_whatsapp}
          </a>
        ) : null}
      </td>

      <td className="px-4 py-3.5">
        {negocio.length > 0 ? (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-0.5 text-[0.78rem]">
            {negocio.map(([etiqueta, valor]) => (
              <div key={etiqueta} className="contents">
                <dt className="text-tinta2">{etiqueta}</dt>
                <dd className="max-w-[220px] text-navy [overflow-wrap:anywhere]">{valor}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <span className="text-[0.82rem] text-tinta2">—</span>
        )}
      </td>

      <td className="px-4 py-3.5">
        {diagnostico ? (
          <div className="flex flex-col items-start gap-2">
            <BarraScore score={diagnostico.score_general} />
            <PillAnalisis status={diagnostico.status} />
          </div>
        ) : (
          <span className="text-[0.82rem] text-tinta2">Sin auditoría</span>
        )}
      </td>

      <td className="px-4 py-3.5 text-[0.82rem] whitespace-nowrap">
        <span className="block font-semibold text-navy">{textoPrecio(fila.monto)}</span>
        <span className="block text-tinta2">{fila.pagadoEn ? fecha(fila.pagadoEn) : fecha(fila.creadoEn)}</span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold ${estado.clase}`}>{estado.texto}</span>
          {fila.simulado ? <span className="text-[0.7rem] text-tinta2">simulado</span> : null}
          {fila.monto === PRECIO_PRUEBA_ARS ? <span className="text-[0.7rem] text-tinta2">prueba</span> : null}
        </span>
      </td>

      <td className="px-4 py-3.5">
        {diagnostico ? (
          <>
            <PillLead estado={diagnostico.lead_status} />
            <span className="mt-1.5 block text-[0.74rem] whitespace-nowrap text-tinta2">
              {fechaRelativa(diagnostico.created_at)}
            </span>
          </>
        ) : null}
      </td>
    </tr>
  );
}
