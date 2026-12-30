"use client";

import {
  PASOS_ANALISIS as PASOS,
  calcularProgreso,
  useSegundosAnalizando,
  type EstadoAnalisis,
} from "@/lib/diagnostico/progreso";
import { Costado, Marco, Titulo } from "./Compra";
import s from "./compra.module.css";
import m from "./marca.module.css";

/** Pantalla de espera del análisis. La comparten `/analizando/[id]` (después
 *  del submit, con polling) y `/d/[token]` (cuando el informe todavía está en
 *  pending o analyzing), para que sea el mismo diseño en los dos lados.
 *
 *  El avance sale de lib/diagnostico/progreso.ts (ahí está qué es real y qué
 *  es estimado). Acá cada canal se tilda cuando termina el paso que lo mira;
 *  "Tu informe" es la parte más larga y no se tilda hasta que el servidor
 *  confirma. */
const CANALES: { nombre: string; ultimoPaso: number }[] = [
  { nombre: "Tu web", ultimoPaso: 1 },
  { nombre: "Google", ultimoPaso: 2 },
  { nombre: "Publicidad en Google y Meta", ultimoPaso: 3 },
  { nombre: "Instagram", ultimoPaso: 3 },
  { nombre: "Tu competencia", ultimoPaso: 4 },
  { nombre: "Tu informe", ultimoPaso: PASOS.length - 1 },
];

export function PantallaAnalizando({
  status = "analyzing",
  transcurridoMs = null,
  listo = false,
  reintento = false,
}: {
  status?: EstadoAnalisis;
  /** Cuánto llevaba en 'analyzing' según el servidor, al momento de la consulta. */
  transcurridoMs?: number | null;
  /** El análisis terminó: completa todo antes de redirigir. */
  listo?: boolean;
  /** Falló y espera el reintento automático: tarda minutos, no segundos. */
  reintento?: boolean;
}) {
  const segundos = useSegundosAnalizando(status, transcurridoMs, listo);
  const { activo, porcentaje, enFila, pasado } = calcularProgreso(status, segundos, listo);
  const pasoActual = activo >= 0 && activo < PASOS.length ? PASOS[activo] : null;
  // El canal en curso es el primero que todavía no terminó.
  const enCurso = enFila ? -1 : CANALES.findIndex((c) => activo <= c.ultimoPaso);

  return (
    <Marco
      costado={
        <Costado titulo="Ya tenemos todo" nota="Lo que facturan e invierten no aparece en el informe.">
          <span>No tenés que hacer nada más. Podés cerrar esta página: el link a tu informe te llega por mail.</span>
        </Costado>
      }
    >
      <div className={s.tarjeta}>
        <span className={m.mk}>Generando tu diagnóstico</span>
        {listo ? <Titulo claro="Tu diagnóstico" magenta="está listo." /> : <Titulo claro="Ya estamos" magenta="mirando tu negocio." />}
        <p style={{ maxWidth: 560 }}>
          {listo
            ? "Te llevamos al informe en un segundo."
            : enFila && reintento
              ? "Algo se cortó y lo volvemos a intentar en unos minutos. No tenés que hacer nada: podés cerrar la pestaña y te avisamos por mail cuando esté listo."
              : enFila
                ? "Tu análisis está en la fila y arranca en unos segundos. Podés cerrar la pestaña: te avisamos por mail cuando esté listo."
                : "En 15 a 20 minutos lo tenés listo en un link que podés abrir desde el celular o la computadora y compartir con tu equipo. Si cerrás, te lo mandamos por mail."}
        </p>

        <div
          role="progressbar"
          aria-label="Avance del análisis"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(porcentaje)}
          className={s.avance}
        >
          <div style={{ width: `${porcentaje}%` }} />
        </div>

        {/* Anuncia el paso nuevo a lectores de pantalla, sin el tick del reloj. */}
        <p className="sr-only" aria-live="polite">
          {listo ? "Análisis terminado" : (pasoActual?.titulo ?? "Análisis en la fila")}
        </p>

        <ol className={s.canales}>
          {CANALES.map((canal, i) => {
            const hecho = activo > canal.ultimoPaso;
            const activa = i === enCurso;
            return (
              <li key={canal.nombre} className={hecho || activa ? undefined : s.pendiente}>
                <span>
                  {canal.nombre}
                  {activa && pasoActual && (
                    <small key={activo}>
                      {pasado ? "Ya casi: estamos terminando los últimos detalles." : pasoActual.detalle}
                    </small>
                  )}
                </span>
                {hecho ? (
                  <span aria-hidden="true" className={s.marca}>✓</span>
                ) : activa ? (
                  <span aria-hidden="true" className={s.giroChico} />
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </Marco>
  );
}
