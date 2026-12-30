import Image from "next/image";

import type { BloqueMarca } from "@/lib/analysis/marcaSchema";
import type { PerfilInstagram } from "@/lib/diagnostico/hechos";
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

export function Marca({ empresa, pg, bloque, perfilIg }: Props & { perfilIg: PerfilInstagram | null }) {
  const { marca, captura } = bloque;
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
            <CelularInstagram bloque={bloque} datos={perfilIg} />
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

/** Su perfil tal como se ve en la app, dentro de un celular. Todo es real:
 *  un número que no se leyó no se dibuja. */
function CelularInstagram({ bloque: { perfil, miniaturas }, datos }: { bloque: BloqueMarca; datos: PerfilInstagram | null }) {
  const numeros = [
    [datos?.publicaciones, "publicaciones"],
    [datos?.seguidores, "seguidores"],
    [datos?.seguidos, "seguidos"],
  ].filter((n): n is [number, string] => typeof n[0] === "number");
  return (
    <div className={`${s.telefono} ${s.ig}`} role="img" aria-label={`El perfil de Instagram @${perfil.usuario}`}>
      <div className={s.igBarra}>
        <Trazo d="M15 5l-7 7 7 7" />
        <b>{perfil.usuario}</b>
        <Trazo d="M5 12h.01M12 12h.01M19 12h.01" grosor={3} />
      </div>
      <div className={s.igCab}>
        {perfil.avatar && <Image unoptimized src={perfil.avatar} alt="" width={80} height={80} />}
        <div>
          {numeros.map(([n, rotulo]) => (
            <div key={rotulo}>
              <b>{comoInstagram(n)}</b>
              <span>{rotulo}</span>
            </div>
          ))}
        </div>
      </div>
      <div className={s.igBio}>
        {perfil.nombre && <b>{perfil.nombre}</b>}
        {perfil.bio && <p>{perfil.bio.replace(/\n\s*\n/g, "\n")}</p>}
        {datos?.link && <span>{datos.link.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span>}
      </div>
      <div className={s.igBotones}>
        <span>Seguir</span>
        <span>Mensaje</span>
      </div>
      <div className={s.igSolapas}>
        <Trazo d="M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16" />
        <Trazo d="M4 4h16v16H4zM10 8.5l6 3.5-6 3.5z" />
        <Trazo d="M4 5h16v15H4zM12 13a2.2 2.2 0 100-4.4 2.2 2.2 0 000 4.4M8 17.5c.6-2 2.1-3 4-3s3.4 1 4 3" />
      </div>
      <div className={s.igFotos}>
        {miniaturas.slice(0, 9).map((src, i) => (
          <Image key={i} unoptimized src={src} alt="" width={110} height={138} />
        ))}
      </div>
    </div>
  );
}

const Trazo = ({ d, grosor = 1.7 }: { d: string; grosor?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** Como los abrevia la app: 9.400, 30,4 mil, 1,2 M. */
function comoInstagram(n: number): string {
  const corto = (x: number) => String(Math.floor(x * 10) / 10).replace(".", ",");
  if (n >= 1_000_000) return `${corto(n / 1_000_000)} M`;
  if (n >= 10_000) return `${corto(n / 1000)} mil`;
  return String(n).replace(/\B(?=(\d{3})+$)/g, ".");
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
