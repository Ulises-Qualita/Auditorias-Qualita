import type { DominioRecorrido } from "./collectors/crawlSite";
import type { AnalysisOutput } from "./schema";

/** La medición repartida entre sitios: la detecta y la puntúa el CÓDIGO.
 *
 *  Hasta analysis-2.2.1 la rúbrica daba 4 de 5 con analítica y conversiones en
 *  la home, aunque la empresa tuviera otros cuatro sitios midiendo cada uno por
 *  su lado. Con cada sitio en una cuenta distinta no hay dónde ver el recorrido
 *  completo, y eso no es una medición madura.
 *
 *  Qué NO es fragmentación:
 *  - Varios ids en un mismo sitio: es una alerta, no baja la nota.
 *  - Cuentas distintas cuando además hay una común a todos los sitios.
 *  - El sitio de un tercero: solo cuentan los que tienen evidencia de ser del
 *    mismo sistema (`mismo_sistema`).
 *  - Un sitio cuyo Tag Manager no se pudo leer: puede tener la cuenta común
 *    adentro, así que no se usa para concluir nada. */

/** 541124730713 y 5491124730713 son el mismo celular argentino: al primero le
 *  falta el 9. Se comparan como uno; se guardan como están escritos. */
export function numeroCanonico(numero: string): string {
  return numero.replace(/^549/, "54");
}

export type Fragmentacion = {
  /** Sitios de la empresa con alguna cuenta detectada, que son los comparados. */
  sitiosComparados: number;
  /** Ninguna cuenta de GA4 es común a todos los sitios que tienen GA4. */
  ga4Separadas: boolean;
  /** Lo mismo con el píxel de Meta. */
  pixelesSeparados: boolean;
  /** Cuentas distintas detectadas en el código de esos sitios. Es un piso. */
  ga4Distintas: number;
  pixelesDistintos: number;
  whatsappDistintos: number;
};

/** El techo del canal Medición cuando está repartida. */
export const MADUREZ_MAX_FRAGMENTADA = 2;

export function evaluarFragmentacion(dominios: DominioRecorrido[]): Fragmentacion {
  const propios = dominios.filter((d) => d.relacion === "principal" || d.relacion === "mismo_sistema");
  const comparables = propios.filter((d) => !d.tagManagerSinLeer);
  const distintos = (listas: string[][]) => new Set(listas.flat()).size;

  return {
    sitiosComparados: comparables.filter((d) => [d.ga4, d.ga4EnTagManager, d.pixeles, d.pixelesEnTagManager].flat().length > 0).length,
    ga4Separadas: sinComun(comparables.map((d) => [...d.ga4, ...d.ga4EnTagManager])),
    pixelesSeparados: sinComun(comparables.map((d) => [...d.pixeles, ...d.pixelesEnTagManager])),
    ga4Distintas: distintos(propios.map((d) => d.ga4)),
    pixelesDistintos: distintos(propios.map((d) => d.pixeles)),
    whatsappDistintos: distintos(propios.map((d) => d.whatsapp.map(numeroCanonico))),
  };
}

/** true si hay dos sitios o más con cuentas y ninguna está en todos. */
function sinComun(cuentas: string[][]): boolean {
  const conAlgo = cuentas.filter((lista) => lista.length > 0);
  if (conAlgo.length < 2) return false;
  return !conAlgo[0].some((id) => conAlgo.every((lista) => lista.includes(id)));
}

export function estaFragmentada(f: Fragmentacion | null | undefined): f is Fragmentacion {
  return Boolean(f && (f.ga4Separadas || f.pixelesSeparados));
}

/** Qué está repartido, en palabras. Sale de conteos verificados. */
export function describirFragmentacion(f: Fragmentacion): string {
  const partes = [
    f.ga4Separadas ? `${f.ga4Distintas} cuentas de Analytics` : null,
    f.pixelesSeparados ? `${f.pixelesDistintos} píxeles de Meta` : null,
  ].filter((parte): parte is string => parte !== null);
  return `${partes.join(" y ")} en ${f.sitiosComparados} sitios de la empresa`;
}

/** Aplica el techo. El prompt ya le explica la regla al modelo; esto es la
 *  garantía. Solo si el modelo puntuó de más se reemplazan además los textos
 *  del canal: un 2 con un insight que dice "las etiquetas están en su lugar"
 *  sería un informe que se contradice. */
export function ajustarMedicion(output: AnalysisOutput, f: Fragmentacion | null | undefined): AnalysisOutput {
  const canal = output.canales.medicion;
  if (!estaFragmentada(f) || canal.madurez <= MADUREZ_MAX_FRAGMENTADA) return output;

  const hallazgo = describirFragmentacion(f);
  // Algunos sitios pueden compartir cuenta entre sí: lo único probado es que
  // ninguna los cubre a todos.
  const consecuencia = f.ga4Separadas
    ? "ninguna cuenta es común a todos los sitios, así que ninguna muestra el recorrido completo"
    : "ningún píxel es común a todos los sitios, así que ninguno reúne a todos los visitantes";

  return {
    ...output,
    canales: {
      ...output.canales,
      medicion: {
        ...canal,
        madurez: MADUREZ_MAX_FRAGMENTADA,
        estado: "parcial",
        insight: `La medición está repartida: ${hallazgo}. Unificarlo va antes que sumar pauta.`,
        checks: [
          {
            tipo: "error" as const,
            titulo: "Medición repartida entre sitios",
            detalle: `Detectamos ${hallazgo}: ${consecuencia}.`,
          },
          ...canal.checks,
        ].slice(0, 6),
      },
    },
    score_canales: {
      ...output.score_canales,
      medicion: { detalle: `${hallazgo}, ${f.ga4Separadas ? "sin una cuenta común" : "sin un píxel común"} a todos.` },
    },
    medicion_deck: output.medicion_deck
      ? {
          ...output.medicion_deck,
          titulo: "La empresa mide, pero sin una base común a todos sus sitios",
          conclusion: `Hay ${hallazgo}: ${consecuencia}.`,
        }
      : output.medicion_deck,
  };
}
