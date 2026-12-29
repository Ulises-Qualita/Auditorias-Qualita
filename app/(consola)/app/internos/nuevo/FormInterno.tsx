"use client";

import { useState, useTransition } from "react";

import {
  CIERRE,
  EQUIPO,
  FACTURACION,
  INVERSION,
  OTRA_PROVINCIA,
  PROVINCIAS,
  VENDE,
  ZONAS,
} from "@/lib/diagnostico/perfil";
import {
  esRedValida,
  esUrlValida,
  LARGOS,
  MAX_COMPETIDORES,
  normalizarRed,
  normalizarSitioCompetidor,
  normalizarWebsite,
} from "@/lib/diagnostico/validacion";
import { generarDiagnostico } from "../actions";

/** El form público (/diagnostico) en versión consola: las mismas preguntas
 *  sobre la empresa y el negocio, con las opciones de lib/diagnostico/perfil.ts,
 *  pero en una sola pantalla y sin contacto ni pago (acá solo entra el equipo
 *  con sesión).
 *
 *  Todo es opcional menos el nombre, al revés que en el form del cliente: un
 *  alta interna se carga muchas veces con lo poco que se sabe de la empresa, y
 *  lo que no se carga no llega al análisis (no se rellena). */

type Campos = {
  name: string;
  website: string;
  red: string;
  vende: string;
  zona: string;
  provincia: string;
  facturacion: string;
  equipo: string;
  cierre: string;
  inversion: string;
};

const INICIALES: Campos = {
  name: "",
  website: "",
  red: "",
  vende: "",
  zona: "",
  provincia: "",
  facturacion: "",
  equipo: "",
  cierre: "",
  inversion: "",
};

export function FormInterno() {
  const [campos, setCampos] = useState<Campos>(INICIALES);
  const [competidores, setCompetidores] = useState<string[]>(() => Array(MAX_COMPETIDORES).fill(""));
  const [errorSitio, setErrorSitio] = useState<string | null>(null);
  const [errorRed, setErrorRed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();

  const faltaProvincia = campos.zona === OTRA_PROVINCIA && !campos.provincia;
  const puedeEnviar =
    campos.name.trim().length > 0 &&
    esUrlValida(campos.website) &&
    esRedValida(campos.red) &&
    !faltaProvincia &&
    !pendiente;

  function actualizar<K extends keyof Campos>(campo: K, valor: string) {
    setCampos((previo) => ({ ...previo, [campo]: valor }));
    if (campo === "website") setErrorSitio(null);
    if (campo === "red") setErrorRed(null);
  }

  function alEnviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!puedeEnviar) return;
    setError(null);

    const payload = {
      ...campos,
      name: campos.name.trim(),
      website: normalizarWebsite(campos.website),
      red: normalizarRed(campos.red),
      provincia: campos.zona === OTRA_PROVINCIA ? campos.provincia : "",
      competidores: competidores.map((c) => c.trim()).filter(Boolean),
    };

    startTransition(async () => {
      // Si sale bien, la action redirige al detalle y esto no vuelve.
      const res = await generarDiagnostico(payload);
      setError(res.error);
    });
  }

  return (
    <form onSubmit={alEnviar} noValidate className="rounded-card border border-linea bg-card p-6 shadow-qualita">
      <Seccion titulo="La empresa">
        <Etiqueta htmlFor="name">Nombre de la empresa</Etiqueta>
        <input
          id="name"
          value={campos.name}
          maxLength={LARGOS.name}
          onChange={(e) => actualizar("name", e.target.value)}
          placeholder="Ej. Constructora del Sur S.A."
          autoComplete="off"
          className={INPUT}
        />

        <Etiqueta htmlFor="website" opcional>
          Sitio web
        </Etiqueta>
        <input
          id="website"
          value={campos.website}
          maxLength={LARGOS.website}
          onChange={(e) => actualizar("website", e.target.value)}
          onBlur={() => {
            const normalizado = normalizarWebsite(campos.website);
            if (normalizado !== campos.website) actualizar("website", normalizado);
            setErrorSitio(esUrlValida(normalizado) ? null : "El sitio no es una URL válida");
          }}
          placeholder="https://empresa.com"
          inputMode="url"
          autoComplete="off"
          aria-invalid={errorSitio ? true : undefined}
          aria-describedby="website-ayuda"
          className={`${INPUT} ${errorSitio ? "border-warn" : ""}`}
        />
        <p id="website-ayuda" className={`-mt-3 mb-4 text-[0.78rem] ${errorSitio ? "text-warn" : "text-tinta2"}`}>
          {errorSitio ?? "Sin sitio, el análisis no tiene qué mirar: el informe sale casi todo a validar."}
        </p>

        <Etiqueta htmlFor="red" opcional>
          Instagram u otra red principal
        </Etiqueta>
        <input
          id="red"
          value={campos.red}
          maxLength={LARGOS.red}
          onChange={(e) => actualizar("red", e.target.value)}
          onBlur={() => {
            const normalizado = normalizarRed(campos.red);
            if (normalizado !== campos.red) actualizar("red", normalizado);
            setErrorRed(esRedValida(normalizado) ? null : "La red social no es válida");
          }}
          placeholder="@empresa"
          autoComplete="off"
          aria-invalid={errorRed ? true : undefined}
          className={`${INPUT} ${errorRed ? "border-warn" : ""}`}
        />
        {errorRed ? <p className="-mt-3 mb-4 text-[0.78rem] text-warn">{errorRed}</p> : null}

        <Opciones id="vende" label="¿Qué venden?" opciones={VENDE} valor={campos.vende} onChange={(v) => actualizar("vende", v)} />
        <Opciones id="zona" label="¿En qué zona venden?" opciones={ZONAS} valor={campos.zona} onChange={(v) => actualizar("zona", v)} />
        {campos.zona === OTRA_PROVINCIA ? (
          <>
            <Etiqueta htmlFor="provincia">¿Cuál?</Etiqueta>
            <select
              id="provincia"
              value={campos.provincia}
              onChange={(e) => actualizar("provincia", e.target.value)}
              className={INPUT}
            >
              <option value="">Elegí la provincia…</option>
              {PROVINCIAS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </>
        ) : null}

        <fieldset className="mb-2">
          <legend className="mb-1.5 text-[0.85rem] font-semibold text-navy">
            Competidores principales <span className="font-normal text-tinta2">opcional · nombre o sitio</span>
          </legend>
          <p className="mb-2 text-[0.78rem] text-tinta2">Vacío, los busca el análisis.</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {competidores.map((valor, i) => (
              <input
                key={i}
                value={valor}
                maxLength={LARGOS.competidor}
                onChange={(e) => setCompetidores((prev) => prev.map((p, j) => (j === i ? e.target.value : p)))}
                onBlur={() => setCompetidores((prev) => prev.map((p, j) => (j === i ? normalizarSitioCompetidor(p) : p)))}
                placeholder={`Competidor ${i + 1}`}
                aria-label={`Competidor ${i + 1}`}
                autoComplete="off"
                className={`${INPUT} mb-0`}
              />
            ))}
          </div>
        </fieldset>
      </Seccion>

      <Seccion titulo="El negocio" desc="Si lo sabés. La facturación y la inversión no se escriben en el informe.">
        <Opciones id="facturacion" label="Facturación mensual aproximada" opciones={FACTURACION} valor={campos.facturacion} onChange={(v) => actualizar("facturacion", v)} />
        <Opciones id="equipo" label="¿Tienen equipo comercial propio?" opciones={EQUIPO} valor={campos.equipo} onChange={(v) => actualizar("equipo", v)} />
        <Opciones id="cierre" label="¿Cuánto tarda en cerrarse una venta?" opciones={CIERRE} valor={campos.cierre} onChange={(v) => actualizar("cierre", v)} />
        <Opciones id="inversion" label="¿Cuánto invierten por mes en marketing?" hint="pauta + agencia" opciones={INVERSION} valor={campos.inversion} onChange={(v) => actualizar("inversion", v)} />
      </Seccion>

      {error ? (
        <p role="alert" className="mt-5 rounded-campo border border-warn/25 bg-warnbg px-3 py-2 text-[0.84rem] font-medium text-warn">
          {error}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-linea2 pt-5">
        <button
          type="submit"
          disabled={!puedeEnviar}
          className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[0.88rem] font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-45"
          style={{ background: "var(--grad)" }}
        >
          {pendiente ? "Generando…" : "Generar diagnóstico"}
        </button>
        <p className="text-[0.8rem] text-tinta2">Queda en Diagnósticos internos, sin contacto y sin contar como lead.</p>
      </div>
    </form>
  );
}

const INPUT =
  "mb-4 w-full rounded-campo border border-linea bg-white px-3.5 py-2.5 text-[0.92rem] text-navy outline-none transition placeholder:text-tinta2 focus:border-magenta focus:shadow-[0_0_0_3px_rgba(181,12,197,.1)]";

function Seccion({ titulo, desc, children }: { titulo: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="mb-2 border-b border-linea2 pb-4 last-of-type:border-none">
      <h2 className="font-sans text-[0.98rem] font-bold text-navy">{titulo}</h2>
      {desc ? <p className="mt-0.5 text-[0.8rem] text-tinta2">{desc}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Pills de una sola opción. Un segundo click sobre la elegida la desmarca:
 *  todo es opcional. */
function Opciones({
  id,
  label,
  hint,
  opciones,
  valor,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  opciones: readonly string[];
  valor: string;
  onChange: (valor: string) => void;
}) {
  return (
    <fieldset className="mb-5">
      <legend className="mb-2 text-[0.85rem] font-semibold text-navy">
        {label} <span className="font-normal text-tinta2">{hint ? `${hint} · ` : ""}opcional</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {opciones.map((opcion) => {
          const activo = valor === opcion;
          return (
            <label
              key={opcion}
              className={`cursor-pointer rounded-full border px-4 py-2 text-[0.84rem] font-medium transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-magenta/40 ${
                activo ? "border-navy bg-navy text-white" : "border-linea text-navy hover:border-tinta2"
              }`}
            >
              <input
                type="radio"
                name={id}
                value={opcion}
                checked={activo}
                onClick={() => activo && onChange("")}
                onChange={() => onChange(opcion)}
                className="sr-only"
              />
              {opcion}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Etiqueta({ htmlFor, opcional, children }: { htmlFor: string; opcional?: boolean; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[0.85rem] font-semibold text-navy">
      {children} {opcional ? <span className="font-normal text-tinta2">opcional</span> : null}
    </label>
  );
}
