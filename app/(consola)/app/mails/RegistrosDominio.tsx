import { registrosDelDominio, type Registro } from "@/lib/email/registros";

const ESTADO: Record<Registro["estado"], { label: string; clase: string }> = {
  ok: { label: "Está", clase: "bg-okbg text-ok" },
  mejorar: { label: "Mejorable", clase: "bg-midbg text-mid" },
  falta: { label: "Falta", clase: "bg-warnbg text-warn" },
  sin_respuesta: { label: "Sin respuesta", clase: "bg-bg text-tinta" },
};

export async function RegistrosDominio({ dominio }: { dominio: string }) {
  const registros = await registrosDelDominio(dominio);
  const faltan = registros.filter((r) => r.estado === "falta").length;
  const sinRespuesta = registros.some((r) => r.estado === "sin_respuesta");

  return (
    <>
      <p className="mb-4 text-[0.85rem] text-navy">
        {faltan > 0
          ? `${faltan === 1 ? "Falta 1 registro" : `Faltan ${faltan} registros`} en ${dominio}.`
          : sinRespuesta
            ? "El DNS no respondió por todos los registros. Volvé a revisar en un rato."
            : `Los 4 registros de ${dominio} están publicados.`}
      </p>
      <ul className="grid grid-cols-1 gap-2">
        {registros.map((r) => (
          <li key={r.nombre} className="rounded-campo border border-linea px-3 py-2.5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <span className="block text-[0.85rem] font-semibold text-navy">{r.nombre}</span>
                <span className="block text-[0.78rem] text-tinta">{r.para}</span>
              </div>
              <span className={`flex-none rounded-full px-2 py-0.5 text-[0.68rem] font-bold ${ESTADO[r.estado].clase}`}>
                {ESTADO[r.estado].label}
              </span>
            </div>
            <dl className="mt-2 grid grid-cols-1 gap-0.5 text-[0.76rem]">
              <Dato k={r.tipo} v={r.host} />
              {r.valor ? <Dato k="Hoy" v={r.valor} /> : null}
            </dl>
            {r.accion ? <p className="mt-2 text-[0.8rem] text-navy">{r.accion}</p> : null}
            {r.sugerido ? (
              <code className="mt-1.5 block rounded-campo bg-bg px-3 py-2 font-mono text-[0.76rem] break-all text-navy select-all">
                {r.sugerido}
              </code>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

function Dato({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-9 flex-none text-tinta">{k}</dt>
      <dd className="min-w-0 truncate font-mono text-navy" title={v}>
        {v}
      </dd>
    </div>
  );
}
