"use client";

import Image from "next/image";
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { IconoConsulta } from "./iconos";
import s from "./landing.module.css";

const CADA_MS = 5000;

/** Los tres hallazgos que rotan en la tarjeta del hero. Son de una auditoría
 *  real, sin nombres: los números no se tocan. */
export function Hallazgos() {
  const [actual, setActual] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const reloj = setInterval(() => setActual((n) => (n + 1) % 3), CADA_MS);
    return () => clearInterval(reloj);
  }, []);

  return (
    <div className={s.pila}>
      <Hallazgo
        activo={actual === 0}
        n={1}
        canal={<><Image src="/landing/google.svg" alt="" width={13} height={13} />Google</>}
        titulo="Aparece en 3 de cada 10 búsquedas de su rubro."
        cierre="En las otras 7 aparecen los portales. El cliente consulta ahí y no en su web."
      >
        <div className={s.diez}>
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i}>{i < 3 && <Relleno demora={0.4 + i * 0.12} />}</div>
          ))}
        </div>
      </Hallazgo>
      <Hallazgo
        activo={actual === 1}
        n={2}
        canal={<><Image src="/landing/meta.svg" alt="" width={18} height={12} />Meta Ads</>}
        titulo="Su competidor tiene 97 anuncios activos. Ella, 11."
        cierre="No hace falta igualarlo: alcanza con que cada producto tenga su propio anuncio."
      >
        <div className={s.barras}>
          <div>
            <span>Competidor</span>
            <div><Relleno demora={0.45} gris /></div>
            <span>97</span>
          </div>
          <div className={s.propia}>
            <span>La empresa</span>
            <div><Relleno demora={0.6} ancho="11%" /></div>
            <span>11</span>
          </div>
        </div>
      </Hallazgo>
      <Hallazgo
        activo={actual === 2}
        n={3}
        canal={<><IconoConsulta tam={14} />Consultas</>}
        titulo="Mide sus 4 sitios por separado y no sabe qué anuncio le trajo cada consulta."
        cierre="Con una sola cuenta para todos, sabría dónde conviene poner la plata."
      >
        <div className={s.sitios}>
          {[1, 2, 3, 4].map((n) => (
            <Fragment key={n}>
              {n > 1 && <i aria-hidden="true">✕</i>}
              <span>Sitio {n}</span>
            </Fragment>
          ))}
        </div>
      </Hallazgo>
    </div>
  );
}

function Hallazgo({ activo, n, canal, titulo, cierre, children }: {
  activo: boolean;
  n: number;
  canal: ReactNode;
  titulo: string;
  cierre: string;
  children: ReactNode;
}) {
  return (
    <div className={`${s.capa} ${s.hallazgo} ${activo ? s.capaActiva : ""}`}>
      <div className={s.hallazgoCab}>
        <span className={s.canal}>{canal}</span>
        <span>Hallazgo real · {n} de 3</span>
      </div>
      <p className={s.hallazgoTitulo}>{titulo}</p>
      {children}
      <div className={s.hallazgoCierre}>{cierre}</div>
    </div>
  );
}

function Relleno({ demora, ancho, gris }: { demora: number; ancho?: string; gris?: boolean }) {
  return <div className={`${s.relleno} ${gris ? s.rellenoGris : ""}`} style={{ "--demora": `${demora}s`, width: ancho } as CSSProperties} />;
}
