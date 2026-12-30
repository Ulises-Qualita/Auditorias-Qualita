import Image from "next/image";

import type { BloqueMarca } from "@/lib/analysis/marcaSchema";
import { Lamina } from "./Laminas";
import s from "./informe.module.css";

/** Las láminas "Marca" e "Instagram" (lib/analysis/marca.ts). No salen de
 *  docs/auditoria-ejemplo.html: se sumaron en analysis-2.11.0. Las imágenes son
 *  data URLs guardadas con el informe, porque los links de Instagram vencen. */

type Props = { empresa: string; pg: number; bloque: BloqueMarca };

const ASPECTO = { mensaje: "Qué dice", imagen: "Cómo se ve", voz: "Cómo habla" } as const;
const ESTADO = {
  coincide: ["Coincide", s.estOk],
  a_medias: ["A medias", s.estMedio],
  no_coincide: ["No coincide", s.estMal],
  a_validar: ["A validar", s.estPend],
} as const;

export function Marca({ empresa, pg, bloque }: Props) {
  const { marca, perfil, captura, miniaturas } = bloque;
  return (
    <Lamina tono="light" empresa={empresa} pg={pg} kicker="Marca" titulo={marca.titulo} conclusion={marca.conclusion}>
      <div className={s.marcaFila}>
        <div className={s.marcaPar}>
          {captura && (
            <figure className={s.marcaLado}>
              <figcaption>En su sitio</figcaption>
              <Image unoptimized className={s.telefono} src={captura} alt={`La home de ${empresa} en celular`} width={250} height={500} />
            </figure>
          )}
          <figure className={s.marcaLado}>
            <figcaption>En Instagram</figcaption>
            <div className={s.perfilIg}>
              <div className={s.perfilCab}>
                {perfil.avatar && <Image unoptimized src={perfil.avatar} alt="" width={80} height={80} />}
                <div>
                  <b>@{perfil.usuario}</b>
                  {perfil.nombre && <span>{perfil.nombre}</span>}
                </div>
              </div>
              {perfil.bio && <p>{perfil.bio}</p>}
              <div className={s.perfilPosts}>
                {miniaturas.slice(0, 3).map((src, i) => (
                  <Image key={i} unoptimized src={src} alt="" width={110} height={138} />
                ))}
              </div>
            </div>
          </figure>
        </div>
        <dl className={s.aspectos}>
          {marca.aspectos.map(({ aspecto, estado, lectura }) => (
            <div key={aspecto}>
              <dt>
                {ASPECTO[aspecto]}
                <span className={ESTADO[estado][1]}>{ESTADO[estado][0]}</span>
              </dt>
              <dd>{lectura}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Lamina>
  );
}

export function Instagram({ empresa, pg, bloque }: Props) {
  const { instagram, miniaturas, leidas, ritmo } = bloque;
  const mayor = Math.max(1, ...instagram.temas.map((t) => t.cantidad));
  return (
    <Lamina
      tono="dark"
      empresa={empresa}
      pg={pg}
      kicker="Instagram"
      titulo={instagram.titulo}
      conclusion={instagram.conclusion}
    >
      <div className={s.igFila}>
        <div>
          <div className={s.igGrilla} role="img" aria-label={`Las últimas ${miniaturas.length} publicaciones`}>
            {miniaturas.map((src, i) => (
              <Image key={i} unoptimized src={src} alt="" width={110} height={138} />
            ))}
          </div>
          {instagram.temas.length > 0 && (
            <div className={s.igTemas}>
              <h3>De qué hablan las últimas {leidas} publicaciones</h3>
              {instagram.temas.map(({ nombre, cantidad }) => (
                <div key={nombre}>
                  <span>{nombre}</span>
                  <i>
                    <i style={{ width: `${(cantidad / mayor) * 100}%` }} />
                  </i>
                  <b>{cantidad}</b>
                </div>
              ))}
            </div>
          )}
        </div>
        <div>
          {ritmo && (
            <div className={s.igNumeros}>
              <div>
                <b>
                  {ritmo.ultimos30}
                  {ritmo.esMinimo && "+"}
                </b>
                <span>{ritmo.ultimos30 === 1 && !ritmo.esMinimo ? "publicación" : "publicaciones"} en los últimos 30 días</span>
              </div>
              <div>
                <b>{ritmo.diasDesdeUltima === 0 ? "Hoy" : ritmo.diasDesdeUltima}</b>
                <span>
                  {ritmo.diasDesdeUltima === 0
                    ? "publicaron por última vez"
                    : `${ritmo.diasDesdeUltima === 1 ? "día" : "días"} desde la última`}
                </span>
              </div>
            </div>
          )}
          <Lista titulo="Lo que funciona" items={instagram.funciona} signo="✓" />
          <Lista titulo="Qué cambiar" items={instagram.cambiar} signo="→" />
        </div>
      </div>
    </Lamina>
  );
}

function Lista({ titulo, items, signo }: { titulo: string; items: string[]; signo: string }) {
  return (
    <div className={s.igLista}>
      <h3>{titulo}</h3>
      <ul>
        {items.map((item, i) => (
          <li key={i}>
            <span aria-hidden="true">{signo}</span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
