import type { AnunciosGoogle, AnunciosMeta, DatosMercado, FichaMercado } from "./collectors/mercado";
import type { SiteFacts } from "./collect";
import type { LecturaPagina } from "./lecturas";
import type { AnalysisOutput } from "./schema";

/** Los números de anuncios y de fichas del informe los pone el CÓDIGO, con lo
 *  que se consultó en esta corrida. El modelo escribe la lectura; si copió mal
 *  una cifra, o la dejó "a validar" teniéndola, acá se corrige.
 *
 *  Lo que no se vio nunca se escribe como cero (ver collectors/mercado.ts). */

type Pauta = NonNullable<AnalysisOutput["google_ads"]>;
type Barras = NonNullable<Pauta["comparativa"]>;

export function completarMercado(
  output: AnalysisOutput,
  facts: SiteFacts,
  lecturas: LecturaPagina[],
  empresa: string,
): AnalysisOutput {
  const propio = facts.mercado ?? null;
  const deCompetidor = mercadoPorSitio(lecturas);
  const datos = (output.mapa_sector ?? []).map((c) => ({ competidor: c, mercado: c.sitio ? deCompetidor(c.sitio) : null }));
  if (!propio && datos.every(({ mercado }) => !mercado)) return output;

  const todos = [{ nombre: empresa, mercado: propio, propio: true }, ...datos.map(({ competidor, mercado }) => ({ nombre: competidor.nombre, mercado, propio: false }))];
  const barras = (valor: (m: DatosMercado) => number | null): Barras =>
    todos.slice(0, 5).map((fila) => ({
      nombre: recortar(fila.nombre, 32),
      valor: fila.mercado ? (valor(fila.mercado)?.toString() ?? null) : null,
      propio: fila.propio,
    }));

  const conversion = facts.tracking?.googleAdsConversion ?? false;
  const pixel = facts.tracking?.metaPixel ?? false;

  return {
    ...output,
    mapa_sector: output.mapa_sector
      ? datos.map(({ competidor, mercado }) => {
          if (!mercado) return competidor;
          const { ficha } = mercado;
          const conNota = ficha.estado === "visto" && ficha.rating !== null;
          return {
            ...competidor,
            celdas: competidor.celdas ? { ...competidor.celdas, ...celdas(mercado, competidor.celdas) } : competidor.celdas,
            rating: conNota ? coma(ficha.rating!) : competidor.rating,
            resenas: conNota && ficha.resenas !== null ? String(ficha.resenas) : competidor.resenas,
          };
        })
      : output.mapa_sector,
    sector:
      output.sector && propio
        ? { ...output.sector, propio: { ...output.sector.propio, ...celdas(propio, output.sector.propio) } }
        : output.sector,
    ficha_google: propio?.ficha.estado === "visto" ? fichaDelInforme(propio.ficha, output.ficha_google) : output.ficha_google,
    google_ads: pautaDelInforme(output.google_ads, propio?.googleAds, {
      comparativa_titulo: "Anuncios en Google en los últimos 30 días (Centro de Transparencia, Argentina)",
      comparativa: barras((m) => m.googleAds.ultimos30),
    }),
    meta_ads: pautaDelInforme(output.meta_ads, propio?.metaAds, {
      comparativa_titulo: "Anuncios activos hoy en Meta (Biblioteca de Anuncios, Argentina)",
      comparativa: barras((m) => m.metaAds.activos),
      destinos: destinos(empresa, propio?.metaAds),
    }),
    score_canales: {
      ...output.score_canales,
      google_ads: { ...output.score_canales.google_ads, madurez: madurezPauta(output.score_canales.google_ads.madurez, propio?.googleAds, conversion) },
      meta_ads: { ...output.score_canales.meta_ads, madurez: madurezPauta(output.score_canales.meta_ads.madurez, propio?.metaAds, pixel) },
    },
  };
}

/** Las fuentes que consultó el código: una cita a una de estas tiene respaldo
 *  aunque ninguna búsqueda web la haya devuelto. */
export function fuentesDelCodigo(facts: SiteFacts, lecturas: LecturaPagina[]): Set<string> {
  const mercados = [facts.mercado, ...lecturas.map((l) => l.mercado)].filter((m): m is DatosMercado => Boolean(m));
  return new Set(
    [
      ...mercados.flatMap((m) => [m.googleAds.fuente, m.metaAds.fuente, m.ficha.fuente, m.marca?.fuente]),
      facts.instagram?.fuente,
      ...lecturas.filter((l) => l.ok).flatMap((l) => [l.url, l.finalUrl]),
      ...(facts.recorrido?.dominios ?? []).flatMap((d) => d.paginas.map((p) => p.url)),
    ]
      .filter((u): u is string => Boolean(u))
      .map(sinBarra),
  );
}

export const sinBarra = (url: string) => url.replace(/\/+$/, "");

/** El mercado de un competidor, por el dominio de su sitio. */
export function mercadoPorSitio(lecturas: LecturaPagina[]) {
  const porDominio = new Map(lecturas.flatMap((l) => (l.mercado ? [[l.mercado.dominio, l.mercado] as const] : [])));
  return (sitio: string): DatosMercado | null => {
    try {
      const url = new URL(/^https?:\/\//i.test(sitio) ? sitio : `https://${sitio}`);
      return porDominio.get(url.hostname.toLowerCase().replace(/^www\./, "")) ?? null;
    } catch {
      return null;
    }
  };
}

type Celdas = NonNullable<AnalysisOutput["sector"]>["propio"];

function celdas(m: DatosMercado, actual: Celdas): Pick<Celdas, "google_ads" | "meta_ads" | "ficha"> {
  const { googleAds, metaAds, ficha } = m;
  return {
    google_ads: googleAds.estado === "visto" ? `${googleAds.ultimos30} en 30 días` : noVisto(googleAds.estado),
    meta_ads: metaAds.estado === "visto" ? `${metaAds.activos} activos` : noVisto(metaAds.estado),
    ficha:
      ficha.estado === "visto" && ficha.rating !== null ? `${coma(ficha.rating)}★ · ${ficha.resenas ?? 0}` : actual.ficha,
  };
}

const noVisto = (estado: string) => (estado === "sin_resultados" ? "no vimos" : "a validar");

function pautaDelInforme(
  bloque: AnalysisOutput["google_ads"],
  propio: AnunciosGoogle | AnunciosMeta | undefined,
  datos: Partial<Pauta>,
): AnalysisOutput["google_ads"] {
  if (!bloque) return bloque;
  const conDatos = datos.comparativa?.some((barra) => barra.valor !== null);
  if (!conDatos) return bloque;
  const vista = propio?.estado === "visto";
  return {
    ...bloque,
    ...datos,
    destinos: datos.destinos?.length ? datos.destinos : bloque.destinos,
    estado: vista ? "verificado" : bloque.estado,
    actividad: vista ? "activa" : bloque.actividad === "activa" ? "desconocida" : bloque.actividad,
    fuentes: vista && propio.fuente ? [...new Set([propio.fuente, ...bloque.fuentes])].slice(0, 4) : bloque.fuentes,
  };
}

function destinos(empresa: string, meta: AnunciosMeta | undefined): string[] {
  if (meta?.estado !== "visto" || meta.muestra === 0) return [];
  return meta.destinos
    .slice(0, 4)
    .map(({ destino, anuncios }) => recortar(`${empresa}: ${anuncios} de ${meta.muestra} revisados → ${destino}`, 80));
}

/** Sin anuncios vistos de la empresa, el canal no puntúa: no pautar es una
 *  decisión y no verlos no es prueba. Con anuncios, sin la etiqueta que mide
 *  ese canal no pasa de 2, y con ella arranca en 3 salvo que el modelo haya
 *  visto que llevan a un destino que no capta. */
function madurezPauta(
  modelo: number | null,
  propio: AnunciosGoogle | AnunciosMeta | undefined,
  midiendo: boolean,
): number | null {
  if (!propio || propio.estado === "no_consultado") return modelo;
  if (propio.estado === "sin_resultados") return null;
  if (!midiendo) return Math.min(modelo ?? 2, 2);
  return modelo ?? 3;
}

function fichaDelInforme(ficha: FichaMercado, actual: AnalysisOutput["ficha_google"]): AnalysisOutput["ficha_google"] {
  if (!ficha.fuente || ficha.rating === null) return actual;
  const detalle = `Ficha de ${ficha.nombre ?? "la empresa"}: ${coma(ficha.rating)} estrellas con ${ficha.resenas ?? 0} reseñas.`;
  return {
    estado: "verificado",
    rating: coma(ficha.rating),
    resenas: ficha.resenas === null ? null : String(ficha.resenas),
    categoria: ficha.categoria ? recortar(ficha.categoria, 80) : null,
    detalle: actual?.estado === "verificado" ? actual.detalle : detalle,
    fuentes: [ficha.fuente],
  };
}

const coma = (valor: number) => valor.toFixed(1).replace(".", ",");
const recortar = (texto: string, largo: number) => (texto.length <= largo ? texto : `${texto.slice(0, largo - 1)}…`);
