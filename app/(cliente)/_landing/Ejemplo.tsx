"use client";

import Image from "next/image";
import { useState } from "react";
import m from "../_components/marca.module.css";
import s from "./landing.module.css";

const PANTALLAS = [
  ["google", "Google", "Si aparecés cuando te buscan, y quién aparece en tu lugar.", 662],
  ["ads", "Publicidad en Google", "Cuántos anuncios tenés vos y cuántos tu competencia.", 644],
  ["meta", "Publicidad en Meta", "Lo que anuncian en Facebook e Instagram, comparado.", 644],
  ["redes", "Redes y reseñas", "Seguidores, nota en Google y cómo te comparás.", 644],
  ["web", "Tu web", "Cómo está armada y qué le falta para vender.", 645],
  ["medicion", "Consultas y medición", "Si podés saber de dónde llega cada consulta.", 644],
] as const;

/** Las pantallas de una auditoría real, sobre el "papel" en 3D. */
export function Ejemplo() {
  const [elegida, setElegida] = useState<string>("google");
  return (
    <div className={s.ejemplo}>
      <div data-rv className={s.solapas}>
        {PANTALLAS.map(([id, nombre, bajada], i) => {
          const activa = id === elegida;
          return (
            <button key={id} type="button" aria-pressed={activa} onClick={() => setElegida(id)} className={`${s.solapa} ${activa ? s.solapaActiva : ""}`}>
              <span className={s.solapaCab}>
                <span className={m.mk}>{i + 1}.</span>
                <span aria-hidden="true" className={s.solapaSigno}>{activa ? "–" : "+"}</span>
              </span>
              <span className={s.solapaNombre}>{nombre}</span>
              <span className={s.solapaBajada}>{bajada}</span>
            </button>
          );
        })}
      </div>
      <div data-rv="papel" className={s.papelCaja}>
        <div aria-hidden="true" className={s.papelSombra} />
        <div className={s.flotaY}>
          <div className={s.flotaR}>
            <div className={s.papel}>
              <div aria-hidden="true" className={s.hoja3} />
              <div aria-hidden="true" className={s.hoja2} />
              <div className={s.hoja1}>
                <div aria-hidden="true" className={s.brillo} />
                <div className={s.hojaCab}>
                  <div>
                    <Image src="/landing/isotipo.png" alt="" width={22} height={22} />
                    <span>Diagnóstico digital</span>
                  </div>
                  <span>Desarrolladora inmobiliaria · CABA · datos anonimizados</span>
                </div>
                <div className={s.hojaCuerpo}>
                  {PANTALLAS.map(([id, nombre, , alto]) => (
                    <div key={id} className={`${s.capa} ${id === elegida ? s.capaActiva : ""}`}>
                      <Image src={`/landing/ejemplo-${id}.webp`} alt={`Pantalla de la auditoría: ${nombre}`} width={1145} height={alto} sizes="(max-width: 1060px) 92vw, 800px" quality={75} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
