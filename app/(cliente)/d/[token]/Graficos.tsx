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

/** [clave, rótulo, singular, plural, femenino] */
const GRUPOS = [
  ["analytics", "Analytics", "cuenta", "cuentas", true],
  ["pixeles", "Píxel de Meta", "píxel", "píxeles", false],
  ["googleAds", "Google Ads", "cuenta", "cuentas", true],
  ["whatsapp", "WhatsApp", "número", "números", false],
] as const;

/** Una fila por sitio, una columna por herramienta: cuántas cuentas distintas
 *  tiene cada sitio. La última fila contesta la pregunta de la lámina: si hay
 *  UNA cuenta que esté en todos, que es la que permite comparar los sitios.
 *  (Reemplaza al mapa de puntos, que no se entendía.) */
export function MapaDeCuentas({ sitios }: { sitios: SitiosInforme }) {
  const { filas, cuentas } = sitios;
  const n = filas.length;
  const grupos = GRUPOS.map(([clave, rotulo, uno, varios, femenino]) => {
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
    const unidad = (k: number) => (k === 1 ? uno : varios);
    return {
      clave,
      rotulo,
      total: `${columnas.length} ${unidad(columnas.length)} en total`,
      porSitio: filas.map((_, i) => columnas.filter((c) => c[i]).length),
      unidad,
      nada: femenino ? "ninguna" : "ninguno",
      comun:
        comunes > 0
          ? { si: true, texto: `Sí, ${comunes === 1 ? (femenino ? "una" : "uno") : comunes}` }
          : separadas
            ? { si: false, texto: `No, ${femenino ? "ninguna" : "ninguno"}` }
            : null,
    };
  }).filter((g) => g.porSitio.some((k) => k > 0));

  return (
    <div className={s.tablaScroll}>
      <table className={s.cuentas}>
        <thead>
          <tr>
            <th />
            {grupos.map((g) => (
              <th key={g.clave} scope="col">
                {g.rotulo}
                <small>{g.total}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, i) => (
            <tr key={fila.dominio}>
              <th scope="row">{fila.dominio}</th>
              {grupos.map((g) => {
                const k = g.porSitio[i];
                return (
                  <td key={g.clave} className={k === 0 ? s.cuentasNada : undefined}>
                    {k === 0 ? g.nada : `${k} ${g.unidad(k)}`}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">¿La misma en los {n} sitios?</th>
            {grupos.map((g) => (
              <td
                key={g.clave}
                className={g.comun ? (g.comun.si ? s.cuentasSi : s.cuentasNo) : s.cuentasNada}
              >
                {g.comun?.texto ?? "a validar"}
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

/** Si TODAS las páginas con un dueño identificado tienen además otro número
 *  sin identificar: entonces se dice una vez en la nota y no en cada fila. */
export function otroNumeroEnTodas(filas: ConsultasInforme): boolean {
  const identificadas = filas.filter((f) => f.empresa || f.tercero);
  return identificadas.length > 1 && identificadas.every((f) => f.sinIdentificar);
}

export function QuienRecibe({ filas, empresa }: { filas: ConsultasInforme; empresa: string }) {
  const sitios = [...new Set(filas.map((f) => f.sitio))];
  const otroPorFila = !otroNumeroEnTodas(filas);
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
                  {otroPorFila && f.sinIdentificar && (f.empresa || f.tercero) && (
                    <small>y otro número, a validar</small>
                  )}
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
