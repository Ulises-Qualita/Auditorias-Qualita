import type { SiteFacts } from "./collect";
import type { AnalysisOutput } from "./schema";

/** La nota de "Sitio web", "Qué ve Google" y, desde analysis-2.10.0, "Google
 *  orgánico", calculada por código.
 *
 *  Por qué: con la misma home, dos corridas dieron 2 y 5 en los dos canales,
 *  porque toda la rúbrica colgaba de una lectura del modelo ("¿el título dice
 *  qué vende?"). Ahora cada condición suma un punto por separado: lo que se
 *  puede contar lo cuenta el código, y la lectura del modelo mueve uno solo.
 *
 *  Al modelo se le pide la EVIDENCIA —las palabras textuales de la home que
 *  nombran lo que vende— y acá se comprueba que estén. */

type MensajeHome = AnalysisOutput["mensaje_home"];

/** Palabras que no dicen qué se vende: le sirven a cualquier empresa. */
const GENERICAS = new Set(
  ("desarrollo desarrollos proyecto proyectos solucion soluciones servicio servicios producto productos empresa empresas " +
    "calidad experiencia experiencias innovacion diseno tecnologia obra obras emprendimiento emprendimientos inicio home " +
    "bienvenido bienvenidos web sitio oficial integral integrales").split(" "),
);
const CONECTORES = new Set("de del la las el los y e o en a para por con sin un una unos unas que tu su sus al".split(" "));

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** true si las palabras citadas están en el texto y alguna es concreta. */
export function diceQueVende(cita: string | null | undefined, texto: string | null | undefined): boolean {
  if (!cita || !texto) return false;
  const palabras = normalizar(cita);
  if (!palabras || !` ${normalizar(texto)} `.includes(` ${palabras} `)) return false;
  return palabras.split(" ").some((p) => p.length > 2 && !GENERICAS.has(p) && !CONECTORES.has(p));
}

/** Con menos páginas internas leídas no se concluye nada sobre ellas. */
const MIN_INTERNAS = 3;

/** null = no se pudo leer la home: ahí rige lo que dice el prompt. */
export function puntuarSitio(facts: SiteFacts, mensaje: MensajeHome): number | null {
  const { seo, pageSpeed } = facts;
  if (!facts.fetch.ok || !seo) return null;
  if (!seo.title && seo.h1Count === 0) return 1;

  const seEntiende =
    diceQueVende(mensaje.title, seo.title) ||
    diceQueVende(mensaje.descripcion, seo.metaDescription) ||
    seo.h1Texts.some((h1) => diceQueVende(mensaje.h1, h1));

  const rendimiento = pageSpeed?.performance ?? null;
  // Lo que no se pudo medir no baja la nota, pero tampoco habilita el 5.
  const respondeBien =
    (facts.fetch.elapsedMs ?? 0) < 2000 &&
    !(facts.tech?.libraries ?? []).some((libreria) => libreria.desactualizada) &&
    (rendimiento === null || rendimiento >= 50 || pageSpeed?.crux?.categoria === "FAST");

  return 2 + sumar(seEntiende, respondeBien, rendimiento !== null && rendimiento >= 80);
}

export function puntuarBusqueda(facts: SiteFacts, mensaje: MensajeHome): number | null {
  const { seo } = facts;
  if (!facts.fetch.ok || !seo) return null;
  if (!seo.title) return 1;

  const largo = seo.metaDescription?.length ?? 0;
  const senales = sumar(largo >= 70 && largo <= 160, seo.h1Count === 1, Boolean(seo.canonical), Boolean(seo.htmlLang));

  // Las páginas internas del sitio principal (la primera es la home).
  const internas = facts.recorrido?.dominios.find((d) => d.relacion === "principal")?.paginas.slice(1) ?? [];
  const faltan = (vacia: (pagina: (typeof internas)[number]) => boolean) => internas.filter(vacia).length;
  const internasEnOrden =
    internas.length >= MIN_INTERNAS &&
    faltan((p) => !p.descripcion) * 3 <= internas.length &&
    faltan((p) => p.h1Total === 0) * 3 <= internas.length;

  return 2 + sumar(diceQueVende(mensaje.title, seo.title), senales >= 3, internasEnOrden);
}

type Seo = NonNullable<AnalysisOutput["seo"]>;

/** Marca las búsquedas que nombran algo propio, aunque el modelo no lo diga. */
function marcarPropias(seo: Seo, facts: SiteFacts): Seo {
  const { nombre, marca } = facts.mercado ?? {};
  const propios = [nombre, ...(marca?.busquedas ?? []).map((b) => b.termino)]
    .map((t) => normalizar(t ?? ""))
    .filter((t) => t.length >= 3);
  return {
    ...seo,
    rankings: seo.rankings.map((r) => ({
      ...r,
      de_marca: r.de_marca === true || propios.some((p) => ` ${normalizar(r.keyword)} `.includes(` ${p} `)),
    })),
  };
}

/** La nota de Google orgánico: solo con las búsquedas de categoría, las de
 *  quien todavía no conoce a la empresa. null = no hubo ninguna concluyente. */
export function puntuarOrganico(rankings: Seo["rankings"], modelo: number | null): number | null {
  const claras = rankings.filter((r) => !r.de_marca && r.aparece !== "no_concluyente");
  if (claras.length === 0) return null;
  const si = claras.filter((r) => r.aparece === "si");
  const parte = si.length / claras.length;
  if (parte === 0) return 1;
  if (parte < 1 / 3) return 2;
  if (parte <= 1 / 2 || !si.some((r) => r.grupo === "b")) return 3;
  // El 5 pide además estar entre los primeros: eso lo leyó el modelo.
  return parte >= 0.8 && modelo === 5 ? 5 : 4;
}

const sumar = (...condiciones: boolean[]) => condiciones.filter(Boolean).length;

/** Pone las notas, y el estado que les corresponde, sobre lo que devolvió
 *  el modelo. Los textos no se tocan. */
export function aplicarRubrica(output: AnalysisOutput, facts: SiteFacts): AnalysisOutput {
  const poner = (canal: "sitio" | "busqueda", madurez: number | null) => {
    const actual = output.canales[canal];
    if (madurez === null || madurez === actual.madurez) return actual;
    const estado = madurez >= 4 ? ("activo" as const) : madurez >= 2 ? ("parcial" as const) : ("fallas_criticas" as const);
    return { ...actual, madurez, estado };
  };
  const seo = output.seo ? marcarPropias(output.seo, facts) : output.seo;
  const organico = output.score_canales?.google_organico;
  return {
    ...output,
    ...(seo && organico
      ? {
          seo,
          score_canales: {
            ...output.score_canales,
            google_organico: { ...organico, madurez: puntuarOrganico(seo.rankings, organico.madurez) },
          },
        }
      : {}),
    canales: {
      ...output.canales,
      sitio: poner("sitio", puntuarSitio(facts, output.mensaje_home)),
      busqueda: poner("busqueda", puntuarBusqueda(facts, output.mensaje_home)),
    },
  };
}
