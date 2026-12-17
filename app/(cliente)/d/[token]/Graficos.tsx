import type { ConsultasInforme, HechosInforme, MarcaInforme, SitiosInforme } from "@/lib/diagnostico/hechos";
import type { DiagnosticResults } from "@/lib/diagnostico/results";
import s from "./informe.module.css";

/** Los gráficos de las láminas. Todos salen de datos ya verificados: acá no se
 *  calcula ninguna nota ni se completa lo que falta. */

/* ---------------- Cómo se ve un título en Google ---------------- */

/** Un resultado de Google simulado. Sin dirección: no la tenemos por fila. */
export function ResultadoGoogle({
  empresa,
  pagina,
  titulo,
  bien = false,
}: {
  empresa: string;
  pagina: string;
  titulo: string;
  bien?: boolean;
}) {
  return (
    <div className={`${s.serp} ${bien ? s.serpBien : ""}`}>
      <div className={s.serpSitio}>
        <span className={s.serpIcono} aria-hidden="true">
          {empresa.trim().charAt(0).toUpperCase()}
        </span>
        {empresa} › {pagina}
      </div>
      <div className={s.serpTitulo}>{titulo}</div>
    </div>
  );
}

/* ---------------- Qué cuentas comparten los sitios ---------------- */

const GRUPOS = [
  ["analytics", "cuenta de Analytics", "cuentas de Analytics", "ninguna común a todos"],
  ["pixeles", "píxel de Meta", "píxeles de Meta", "ninguno común a todos"],
  ["googleAds", "cuenta de Google Ads", "cuentas de Google Ads", "ninguna común a todos"],
  ["whatsapp", "WhatsApp", "WhatsApp", "ninguno común a todos"],
] as const;

/** Columnas que se dibujan por grupo: con más, los puntos no entran. */
const MAX_COLUMNAS = 8;

/** Una fila por sitio, una columna por cuenta distinta. Una columna llena es
 *  una cuenta que está en todos los sitios: esa es la que permite comparar. */
export function MapaDeCuentas({ sitios }: { sitios: SitiosInforme }) {
  const { filas, cuentas } = sitios;
  const grupos = GRUPOS.map(([clave, uno, varios, ninguna]) => {
    const columnas = cuentas[clave];
    const comunes = columnas.filter((c) => c.every(Boolean)).length;
    // "Ninguna es común" solo se afirma si en todos los sitios se detectó algo;
    // en Analytics y píxeles ya lo decidió el código que aplica el techo.
    const separadas =
      clave === "analytics"
        ? sitios.analyticsSeparadas
        : clave === "pixeles"
          ? sitios.pixelesSeparados
          : filas.every((_, i) => columnas.some((c) => c[i]));
    return {
      clave,
      columnas: columnas.slice(0, MAX_COLUMNAS),
      cuantas: columnas.length,
      rotulo: columnas.length === 1 ? uno : varios,
      lectura: comunes > 0 ? `${comunes} en todos` : separadas ? ninguna : "",
      comun: comunes > 0,
    };
  }).filter((g) => g.columnas.length > 0);

  return (
    <div className={s.tablaScroll}>
      <table className={s.mapa}>
        <thead>
          <tr>
            <th />
            {grupos.map((g) => (
              <th key={g.clave} colSpan={g.columnas.length} scope="colgroup" className={s.mapaGrupo}>
                <span className={s.mapaNumero}>{g.cuantas}</span>
                {g.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, i) => (
            <tr key={fila.dominio}>
              <th scope="row">{fila.dominio}</th>
              {grupos.map((g) =>
                g.columnas.map((columna, j) => (
                  <td
                    key={`${g.clave}-${j}`}
                    className={`${j === 0 ? s.mapaInicio : ""} ${columna.every(Boolean) ? s.mapaLinea : ""}`}
                  >
                    <span
                      className={`${s.punto} ${columna[i] ? (columna.every(Boolean) ? s.puntoComun : s.puntoSi) : ""}`}
                      title={`${columna[i] ? "Detectado" : "No detectado"} en ${fila.dominio}`}
                      role="img"
                      aria-label={columna[i] ? "detectado" : "no detectado"}
                    />
                  </td>
                )),
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            {grupos.map((g) => (
              <td key={g.clave} colSpan={g.columnas.length} className={g.comun ? s.mapaComun : undefined}>
                {g.lectura}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/* ---------------- En cuántas búsquedas aparece ---------------- */

type Rankings = NonNullable<DiagnosticResults["seo"]>["rankings"];

/** "1 de 8". Lo no concluyente no cuenta ni a favor ni en contra. */
export function conteoBusquedas(rankings: Rankings): { aparece: number; total: number } {
  const claras = rankings.filter((r) => r.aparece !== "no_concluyente");
  return { aparece: claras.filter((r) => r.aparece === "si").length, total: claras.length };
}

export function EnCuantasAparece({ rankings }: { rankings: Rankings }) {
  const { aparece, total } = conteoBusquedas(rankings);
  if (total === 0) return null;
  return (
    <div>
      <div className={s.cuantas}>
        {aparece} <small>de {total} búsquedas</small>
      </div>
      <div className={s.unidades} aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`${s.unidad} ${i < aparece ? s.unidadSi : ""}`} />
        ))}
      </div>
    </div>
  );
}

/** Quiénes se repiten en los resultados, y en cuántas búsquedas. */
export function quienesOcupan(rankings: Rankings): Array<{ nombre: string; valor: string }> {
  const veces = new Map<string, { nombre: string; n: number }>();
  for (const r of rankings) {
    const unicos = new Map(r.ocupan.map((o) => [o.trim().toLowerCase(), o.trim()]));
    for (const [clave, nombre] of unicos) {
      const previo = veces.get(clave);
      veces.set(clave, { nombre: previo?.nombre ?? nombre, n: (previo?.n ?? 0) + 1 });
    }
  }
  return [...veces.values()]
    .filter((v) => v.n > 1)
    .sort((x, y) => y.n - x.n)
    .slice(0, 4)
    .map((v) => ({ nombre: v.nombre, valor: String(v.n) }));
}

/* ---------------- Quién anuncia al buscar la marca ---------------- */

/** Una fila por búsqueda. Sin anuncios a la vista se dice "no vimos": cambian
 *  con la hora y con quién busca. */
export function SobreLaMarca({ marca, empresa }: { marca: MarcaInforme; empresa: string }) {
  return (
    <div>
      <div className={s.ct}>Quién anuncia cuando la buscan por su nombre</div>
      <dl className={s.marcaLista}>
        {marca.map((b) => (
          <div key={b.termino}>
            <dt>“{b.termino}”</dt>
            <dd>
              {b.ajenos.map(({ nombre, aSitioPropio }) => (
                <span className={s.marcaAjeno} key={nombre}>
                  {nombre}
                  {aSitioPropio && <small> → sitio de {empresa}</small>}
                </span>
              ))}
              {b.cubre && <span className={s.marcaPropio}>{empresa}</span>}
              {b.ajenos.length === 0 && !b.cubre && <span className={s.marcaNada}>no vimos</span>}
            </dd>
          </div>
        ))}
      </dl>
      <div className={s.note}>
        Anuncios que mostró Google Argentina el día del relevamiento. Cambian según la hora, el lugar y quién busca.
      </div>
    </div>
  );
}

/* ---------------- Quién recibe la consulta ---------------- */

export function QuienRecibe({ filas, empresa }: { filas: ConsultasInforme; empresa: string }) {
  const sitios = [...new Set(filas.map((f) => f.sitio))];
  return (
    <div className={s.recibe}>
      <div className={s.recibeCab} aria-hidden="true">
        <span>La página que se abre</span>
        <span />
        <span>De quién es el WhatsApp</span>
      </div>
      {sitios.map((sitio) => (
        <div className={s.recibeSitio} key={sitio}>
          {filas
            .filter((f) => f.sitio === sitio)
            .map((f) => (
              <div className={`${s.recibeFila} ${f.tercero ? s.recibeAjena : ""}`} key={f.version}>
                <span>
                  {sitio}
                  {f.version !== "/" && <b>{f.version}</b>}
                  {f.enlazada && <small>enlazada desde el sitio de {empresa}</small>}
                </span>
                <i aria-hidden="true" />
                <span>
                  {[f.empresa ? empresa : null, f.tercero].filter(Boolean).join(" y ") || "a validar"}
                  {f.sinIdentificar && (f.empresa || f.tercero) && <small>y otro número, a validar</small>}
                </span>
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}

/* ---------------- Qué les falta a las páginas leídas ---------------- */

export function GrillaPaginas({ paginas }: { paginas: NonNullable<HechosInforme["paginas"]> }) {
  const filas: Array<[string, number]> = [
    ["sin descripción para Google", paginas.sinDescripcion],
    ["sin encabezado principal", paginas.sinH1],
  ];
  return (
    <div className={s.grillas}>
      {filas
        .filter(([, faltan]) => faltan > 0)
        .map(([rotulo, faltan]) => (
          <div key={rotulo}>
            <div className={s.grillaRotulo}>
              <b>
                {faltan} de {paginas.leidas}
              </b>{" "}
              páginas leídas, {rotulo}
            </div>
            <div className={s.grilla} aria-hidden="true">
              {Array.from({ length: paginas.leidas }, (_, i) => (
                <span key={i} className={i < faltan ? s.paginaMal : undefined} />
              ))}
            </div>
          </div>
        ))}
    </div>
  );
}

/* ---------------- A dónde lleva el clic de los anuncios ---------------- */

const COLOR_DESTINO = [s.fMg, s.fNv, s.fGr];
const color = (i: number) => COLOR_DESTINO[Math.min(i, 2)];

type Reparto = { nombre: string; total: number; partes: Array<{ destino: string; n: number }> };

/** Los destinos los escribe el código como "Abv: 8 de 10 revisados → WhatsApp"
 *  (completarMercado.ts). Con otra forma, null: se muestran como texto. */
export function leerDestinos(destinos: string[]): Reparto[] | null {
  const repartos = new Map<string, Reparto>();
  for (const texto of destinos) {
    const m = texto.match(/^(.+): (\d+) de (\d+) revisados → (.+)$/);
    if (!m) return null;
    const reparto = repartos.get(m[1]) ?? { nombre: m[1], total: Number(m[3]), partes: [] };
    reparto.partes.push({ destino: m[4], n: Number(m[2]) });
    repartos.set(m[1], reparto);
  }
  const lista = [...repartos.values()];
  const cierra = lista.every((r) => r.partes.reduce((suma, p) => suma + p.n, 0) <= r.total);
  return lista.length > 0 && cierra ? lista : null;
}

export function Destinos({ repartos }: { repartos: Reparto[] }) {
  return (
    <>
      {repartos.map((r) => (
        <div className={s.reparto} key={r.nombre}>
          <div className={s.grillaRotulo}>
            <b>{r.nombre}</b> · {r.total} anuncios revisados
          </div>
          <div className={s.unidades} aria-hidden="true">
            {r.partes.flatMap((p, i) =>
              Array.from({ length: p.n }, (_, j) => (
                <span key={`${i}-${j}`} className={`${s.unidad} ${color(i)}`} title={p.destino} />
              )),
            )}
          </div>
          <ul className={s.leyenda}>
            {r.partes.map((p, i) => (
              <li key={p.destino}>
                <i className={color(i)} aria-hidden="true" />
                <b>{p.n}</b> {p.destino}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
