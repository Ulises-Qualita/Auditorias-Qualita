import "server-only";

import { normalizarDominio } from "./checkDmarc";

/** Lo que muestran las herramientas públicas de una empresa: sus anuncios en
 *  Google y en Meta y su ficha de Google. Se arman con JavaScript, así que ni
 *  la búsqueda web ni `fetchSite` las leen: se consultan con SerpApi y Apify.
 *
 *  Los números los pone este código, con su fuente y su fecha; el modelo solo
 *  los interpreta. Y un cero NUNCA es "no pauta": el anunciante puede llevar a
 *  otro dominio o usar otra página. Con ABV, el ID que figura en su perfil de
 *  Facebook devuelve 0 y la página real tiene 20 activos. */

export const MERCADO_VERSION = "mercado-1.1.0";

/** - visto: hay un dato, con su fuente.
 *  - sin_resultados: se consultó y no apareció nada que sea de la empresa.
 *  - no_consultado: no se pudo mirar (sin clave, sin cupo, falló). */
type Estado = "visto" | "sin_resultados" | "no_consultado";
type Motivo = "sin_clave" | "sin_cupo" | "clave_rechazada" | "fallo" | null;
export type Base = { estado: Estado; motivo: Motivo; fuente: string | null };

export type AnunciosGoogle = Base & {
  /** Anuncios vistos en los últimos 30 días, en Argentina. */
  ultimos30: number | null;
  /** Todos los que guarda el Centro de Transparencia. Solo para la empresa. */
  historicos: number | null;
  anunciante: string | null;
};
export type AnunciosMeta = Base & {
  /** Anuncios activos hoy, en Argentina. */
  activos: number | null;
  pagina: string | null;
  /** A dónde lleva el clic, sobre una muestra de los activos. */
  destinos: Array<{ destino: string; anuncios: number }>;
  muestra: number;
};
export type FichaMercado = Base & {
  nombre: string | null;
  rating: number | null;
  resenas: number | null;
  categoria: string | null;
};
/** Quién anuncia en Google cuando alguien busca a la empresa por su nombre. */
export type AnunciosMarca = Base & {
  busquedas: Array<{
    termino: string;
    /** Como en Base: sin anuncios a la vista no es que nadie anuncie. Cambian
     *  con la hora, el lugar y quién busca. */
    estado: Estado;
    anunciantes: Array<{
      nombre: string;
      dominio: string;
      /** El anuncio es de la propia empresa: está cubriendo su nombre. */
      propio: boolean;
      /** Anuncia otro, pero el clic lleva a un sitio de la empresa: lo que
       *  hace una inmobiliaria que vende la obra. */
      aSitioPropio: boolean;
      /** El texto del anuncio dice la marca, no solo aparece al buscarla. */
      nombra: boolean;
    }>;
  }>;
};
export type DatosMercado = {
  nombre: string;
  dominio: string;
  consultadoEn: string;
  googleAds: AnunciosGoogle;
  metaAds: AnunciosMeta;
  ficha: FichaMercado;
  /** Solo de la empresa, desde mercado-1.1.0. */
  marca?: AnunciosMarca | null;
};

export type PedidoMercado = {
  nombre: string;
  dominio: string;
  /** Afina la búsqueda de la ficha. */
  provincia: string | null;
  /** El HTML de la home, para el enlace a su Facebook. */
  html: string | null;
  /** Los dominios con prueba de ser de la empresa. Solo para la empresa: con
   *  ellos se suman los anuncios de su cuenta que llevan a sus otros sitios,
   *  el histórico y los destinos de Meta. */
  propios?: string[];
  /** Cómo la busca quien ya la conoce (ver terminosDeMarca). */
  marcas?: string[];
};

const ARGENTINA = "2032";
const ACTOR = "apify~facebook-ads-scraper";
/** Tope de gasto de cada consulta a Apify. Cobra por anuncio devuelto. */
const TOPE_USD = "0.1";
const MUESTRA = 10;

export async function consultarMercado(pedido: PedidoMercado): Promise<DatosMercado> {
  const [googleAds, metaAds, ficha, marca] = await Promise.all([
    anunciosGoogle(pedido).catch((e) => ({ ...fallo(e), ultimos30: null, historicos: null, anunciante: null })),
    anunciosMeta(pedido).catch((e) => ({ ...fallo(e), activos: null, pagina: null, destinos: [], muestra: 0 })),
    fichaGoogle(pedido).catch((e) => ({ ...fallo(e), nombre: null, rating: null, resenas: null, categoria: null })),
    pedido.marcas?.length ? anunciosMarca(pedido.marcas, pedido.propios ?? [pedido.dominio]) : null,
  ]);
  return {
    nombre: pedido.nombre,
    dominio: pedido.dominio,
    consultadoEn: new Date().toISOString(),
    googleAds,
    metaAds,
    ficha,
    marca,
  };
}

/* ------------------------------------------------------------ Google Ads */

type RespuestaAds = {
  search_information?: { total_results?: number };
  ad_creatives?: Array<{ advertiser_id?: string; advertiser?: string; target_domain?: string }>;
};

async function anunciosGoogle({ dominio, propios }: PedidoMercado): Promise<AnunciosGoogle> {
  const total = (r: RespuestaAds) => r.search_information?.total_results ?? r.ad_creatives?.length ?? 0;
  const buscar = (filtro: Record<string, string>) =>
    serpapi<RespuestaAds>({ engine: "google_ads_transparency_center", region: ARGENTINA, num: "100", ...filtro });
  const url = (ruta: string) => `https://adstransparency.google.com/${ruta}`;
  const porDominio = url(`?region=AR&domain=${dominio}`);

  // A un competidor le alcanza con una consulta. A la empresa se le buscan
  // primero todos, para dar con su cuenta de anunciante.
  const primera = await buscar({ text: dominio, ...(propios ? {} : ultimos30Dias()) });
  const creativos = primera.ad_creatives ?? [];
  if (creativos.length === 0) {
    return { estado: "sin_resultados", motivo: null, fuente: porDominio, ultimos30: null, historicos: null, anunciante: null };
  }
  const anunciantes = new Map(creativos.map((c) => [c.advertiser_id, c.advertiser ?? null]));
  const [id, anunciante] = [...anunciantes][0];
  const visto = { estado: "visto" as const, motivo: null, anunciante: anunciantes.size === 1 ? anunciante : null };

  if (!propios) return { ...visto, fuente: porDominio, ultimos30: total(primera), historicos: null };

  if (anunciantes.size === 1 && id) {
    const [todos, mes] = await Promise.all([
      buscar({ advertiser_id: id }),
      buscar({ advertiser_id: id, ...ultimos30Dias() }),
    ]);
    // La cuenta puede ser de una agencia, con anuncios de otros clientes: se
    // usa solo si todo lo que declara destino va a sitios de la empresa.
    const ajenos = (todos.ad_creatives ?? []).some(
      (c) => c.target_domain && !propios.includes(normalizarDominio(c.target_domain) ?? ""),
    );
    if (!ajenos) {
      return { ...visto, fuente: url(`advertiser/${id}?region=AR`), ultimos30: total(mes), historicos: total(todos) };
    }
  }
  const mes = await buscar({ text: dominio, ...ultimos30Dias() });
  return { ...visto, fuente: porDominio, ultimos30: total(mes), historicos: total(primera) };
}

function ultimos30Dias() {
  const dia = (ms: number) => new Date(ms).toISOString().slice(0, 10).replaceAll("-", "");
  return { start_date: dia(Date.now() - 30 * 86_400_000), end_date: dia(Date.now()) };
}

/* ------------------------------------------------- Anuncios sobre la marca */

/** Cada término gasta una búsqueda de SerpApi. */
export const MAX_TERMINOS = 4;
const plano = (t: string) => t.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();

/** El nombre de la empresa y el de sus otros sitios, que suelen ser productos
 *  o proyectos con marca propia. Salen de los títulos que leyó el recorrido:
 *  "Decó Polo - Simplemente Único" en decopolo.com.ar es "Decó Polo". */
export function terminosDeMarca(
  empresa: string,
  sitios: Array<{ dominio: string; relacion: string; paginas: Array<{ url: string; titulo?: string | null }> }>,
): string[] {
  const tituloHome = (s: (typeof sitios)[number]) =>
    [...s.paginas].sort((a, b) => a.url.length - b.url.length)[0]?.titulo ?? "";

  let nombre = empresa.trim();
  if (plano(nombre).length <= 4) {
    // Unas siglas solas traen cualquier cosa: se les suma la palabra que les
    // sigue en su propio título ("ABV. Desarrollos hechos…" → "ABV Desarrollos").
    const principal = sitios.find((s) => s.relacion === "principal");
    const palabras = (principal ? tituloHome(principal) : "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const i = palabras.findIndex((p) => plano(p) === plano(nombre));
    const sigue = i >= 0 ? palabras.slice(i + 1).find((p) => p.length >= 5) : undefined;
    if (sigue) nombre = `${palabras[i]} ${sigue}`;
  }

  const otros = sitios
    .filter((s) => s.relacion === "mismo_sistema")
    .map((s) => {
      const etiqueta = plano(s.dominio.split(".")[0]);
      const [marca] = tituloHome(s).split(/\s[-–—|·]\s|[|:]/);
      const igual = plano(marca).length >= 4 && (etiqueta.includes(plano(marca)) || plano(marca).includes(etiqueta));
      return igual && marca.length <= 40 ? marca.trim() : s.dominio.split(".")[0];
    });
  const vistos = new Set<string>();
  return [nombre, ...otros]
    .filter((t) => plano(t) && !vistos.has(plano(t)) && vistos.add(plano(t)))
    .slice(0, MAX_TERMINOS);
}

type Anuncio = { title?: string; description?: string; link?: string; displayed_link?: string; source?: string };

async function anunciosMarca(marcas: string[], propios: string[]): Promise<AnunciosMarca> {
  let motivo: Motivo = null;
  const busquedas = await Promise.all(
    marcas.slice(0, MAX_TERMINOS).map(async (termino) => {
      const { motivo: falla, ...busqueda } = await quienAnuncia(termino, propios);
      motivo = falla ?? motivo;
      return busqueda;
    }),
  );
  const alguna = (estado: Estado) => busquedas.some((b) => b.estado === estado);
  return {
    estado: alguna("visto") ? "visto" : alguna("sin_resultados") ? "sin_resultados" : "no_consultado",
    motivo,
    fuente: `https://www.google.com.ar/search?q=${encodeURIComponent(marcas[0])}`,
    busquedas,
  };
}

export type QuienAnuncia = AnunciosMarca["busquedas"][number] & { motivo: Motivo };

/** Quién paga anuncios en Google al buscar algo. Gasta una búsqueda. */
export async function quienAnuncia(termino: string, propios: string[]): Promise<QuienAnuncia> {
  try {
    // google_ads y no google: es el que SerpApi ofrece para traer avisos.
    // No documenta gl ni google_domain: el país sale de location.
    const r = await serpapi<{ ads?: Anuncio[] }>({
      engine: "google_ads",
      q: termino,
      location: "Buenos Aires,Argentina",
      hl: "es",
    });
    const anunciantes = leerAnunciantes(r.ads ?? [], termino, propios);
    return { termino, estado: anunciantes.length > 0 ? "visto" : "sin_resultados", anunciantes, motivo: null };
  } catch (error) {
    return { termino, estado: "no_consultado", anunciantes: [], motivo: fallo(error).motivo };
  }
}

/** Uno por dominio, en el orden en que los puso Google. */
export function leerAnunciantes(
  anuncios: Anuncio[],
  termino: string,
  propios: string[],
): AnunciosMarca["busquedas"][number]["anunciantes"] {
  const porDominio = new Map<string, AnunciosMarca["busquedas"][number]["anunciantes"][number]>();
  const etiquetas = [termino, ...propios.map((p) => p.split(".")[0])].map(plano);
  for (const a of anuncios) {
    // El enlace suele ser un redirect de Google: manda la dirección que el
    // anuncio muestra ("https://www.depampa.com › proyecto").
    const dominio = [a.displayed_link?.split("›")[0].trim(), a.link]
      .map((url) => normalizarDominio(url ?? ""))
      .find((d) => d && !/(^|\.)google\.[a-z.]+$/.test(d));
    if (!dominio) continue;
    const nombra = plano(`${a.title ?? ""} ${a.description ?? ""}`).includes(plano(termino));
    const previo = porDominio.get(dominio);
    if (previo) {
      previo.nombra ||= nombra;
      continue;
    }
    const nombre = a.source?.trim() || dominio;
    const sitioPropio = propios.some((p) => dominio === p || dominio.endsWith(`.${p}`));
    // "Ocampo Propiedades" con la dirección decopolo.com.ar no es la empresa.
    const firma = plano(nombre);
    const firmaPropia = etiquetas.some((e) => firma.includes(e) || (firma.length >= 3 && e.includes(firma)));
    porDominio.set(dominio, {
      nombre: nombre.length <= 32 ? nombre : dominio,
      dominio,
      propio: sitioPropio && firmaPropia,
      aSitioPropio: sitioPropio && !firmaPropia,
      nombra,
    });
  }
  return [...porDominio.values()].slice(0, 6);
}

/* ------------------------------------------------------- Ficha de Google */

type Lugar = { title?: string; rating?: number; reviews?: number; type?: string | string[]; website?: string; place_id?: string };

async function fichaGoogle({ nombre, dominio, provincia }: PedidoMercado): Promise<FichaMercado> {
  const r = await serpapi<{ place_results?: Lugar; local_results?: Lugar[] }>({
    engine: "google_maps",
    type: "search",
    q: [nombre, provincia].filter(Boolean).join(" "),
    hl: "es",
    gl: "ar",
  });
  // Solo vale la ficha que enlaza al sitio de la empresa: hay homónimos.
  const lugar = [r.place_results, ...(r.local_results ?? [])].find(
    (l) => l?.website && normalizarDominio(l.website) === dominio,
  );
  if (!lugar) {
    return { estado: "sin_resultados", motivo: null, fuente: null, nombre: null, rating: null, resenas: null, categoria: null };
  }
  return {
    estado: "visto",
    motivo: null,
    fuente: lugar.place_id ? `https://www.google.com/maps/place/?q=place_id:${lugar.place_id}` : null,
    nombre: lugar.title ?? null,
    rating: lugar.rating ?? null,
    resenas: lugar.reviews ?? null,
    categoria: (Array.isArray(lugar.type) ? lugar.type[0] : lugar.type) ?? null,
  };
}

/* -------------------------------------------------------------- Meta Ads */

type AnuncioMeta = {
  pageID?: string;
  pageName?: string;
  totalCount?: number;
  results?: Array<{ pageID?: string; totalCount?: number }>;
  pageInfo?: { page?: { name?: string } | null };
  snapshot?: { pageName?: string; linkUrl?: string | null; cards?: Array<{ linkUrl?: string | null }> };
};

const biblioteca = (filtro: string) =>
  `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=AR&media_type=all&${filtro}`;
const enlaceDe = (a: AnuncioMeta) => a.snapshot?.linkUrl ?? a.snapshot?.cards?.find((c) => c.linkUrl)?.linkUrl ?? null;

async function anunciosMeta(pedido: PedidoMercado): Promise<AnunciosMeta> {
  const pagina = (await paginaPorEnlace(pedido.html)) ?? (await paginaPorNombre(pedido));
  const nada = { motivo: null, activos: null, pagina: null, destinos: [], muestra: 0 };
  if (!pagina) return { estado: "sin_resultados", fuente: null, ...nada };

  const fuente = biblioteca(`search_type=page&view_all_page_id=${pagina.id}`);
  const [conteo, muestra] = await Promise.all([
    apify({ startUrls: [{ url: fuente }], onlyTotal: true, activeStatus: "active" }),
    pedido.propios ? apify({ startUrls: [{ url: fuente }], resultsLimit: MUESTRA, activeStatus: "active" }) : [],
  ]);
  const activos = conteo[0]?.totalCount ?? conteo[0]?.results?.[0]?.totalCount ?? 0;
  if (activos === 0) return { estado: "sin_resultados", fuente, ...nada, pagina: pagina.nombre };

  const destinos = new Map<string, number>();
  for (const anuncio of muestra.filter((a) => a.snapshot)) {
    const destino = nombreDestino(enlaceDe(anuncio));
    if (destino) destinos.set(destino, (destinos.get(destino) ?? 0) + 1);
  }
  return {
    estado: "visto",
    motivo: null,
    fuente,
    activos,
    pagina: pagina.nombre,
    destinos: [...destinos].map(([destino, anuncios]) => ({ destino, anuncios })).sort((a, b) => b.anuncios - a.anuncios),
    muestra: [...destinos.values()].reduce((suma, n) => suma + n, 0),
  };
}

type Pagina = { id: string; nombre: string | null };

/** El Facebook que enlaza su propio sitio es la mejor prueba. De ahí sale solo
 *  el ID: ese total cuenta también lo inactivo y lo de otros países. */
async function paginaPorEnlace(html: string | null): Promise<Pagina | null> {
  const enlace = facebookDe(html);
  if (!enlace) return null;
  const [item] = await apify({ startUrls: [{ url: enlace }], onlyTotal: true, activeStatus: "active" });
  const id = item?.results?.[0]?.pageID;
  return id ? { id, nombre: item.pageInfo?.page?.name ?? null } : null;
}

export function facebookDe(html: string | null): string | null {
  for (const [enlace] of (html ?? "").matchAll(/https?:\/\/(?:www\.|m\.|es-la\.)?facebook\.com\/[^"'\s<>\\]+/gi)) {
    const ruta = enlace.replace(/^https?:\/\/[^/]+\//, "").replaceAll("&amp;", "&");
    if (/^profile\.php\?id=\d+/.test(ruta)) return `https://www.facebook.com/${ruta.match(/^profile\.php\?id=\d+/)![0]}`;
    const nombre = ruta.match(/^[\w.-]+/)?.[0];
    if (!nombre || /^(tr|sharer|sharer\.php|share|share\.php|plugins|dialog|v\d.*|groups|events|watch|login.*|policy.*|profile\.php|wp-.*|pages|people|p|ads|\d{4})$/i.test(nombre)) continue;
    return `https://www.facebook.com/${nombre}`;
  }
  return null;
}

/** Sin enlace, se busca por el nombre. El nombre solo no alcanza salvo que sea
 *  idéntico: si la página apenas lo contiene, algún anuncio suyo tiene que
 *  llevar al sitio. Una inmobiliaria que publicita una obra ajena no entra. */
async function paginaPorNombre({ nombre, dominio }: PedidoMercado): Promise<Pagina | null> {
  // El segundo intento, con el nombre del dominio: "De Pampa" no encuentra
  // los anuncios de "DePampa".
  const etiqueta = dominio.split(".")[0];
  for (const texto of nombre.toLowerCase() === etiqueta ? [nombre] : [nombre, etiqueta]) {
    const url = biblioteca(`search_type=keyword_exact_phrase&q=${encodeURIComponent(`"${texto}"`)}`);
    const anuncios = await apify({ startUrls: [{ url }], resultsLimit: MUESTRA, activeStatus: "active" });
    const pagina = elegirPagina(anuncios, texto, dominio);
    if (pagina) return pagina;
  }
  return null;
}

export function elegirPagina(anuncios: AnuncioMeta[], nombre: string, dominio: string): Pagina | null {
  const buscado = plano(nombre);
  const paginas = new Map<string, { nombre: string; anuncios: number; enlaza: boolean }>();
  for (const a of anuncios) {
    const nombrePagina = a.pageName ?? a.snapshot?.pageName;
    if (!a.pageID || !nombrePagina) continue;
    const p = paginas.get(a.pageID) ?? { nombre: nombrePagina, anuncios: 0, enlaza: false };
    p.anuncios += 1;
    p.enlaza ||= normalizarDominio(enlaceDe(a) ?? "") === dominio;
    paginas.set(a.pageID, p);
  }
  const [elegida] = [...paginas]
    .filter(([, p]) => plano(p.nombre) === buscado || (buscado.length >= 4 && plano(p.nombre).includes(buscado) && p.enlaza))
    .sort(([, a], [, b]) => Number(b.enlaza) - Number(a.enlaza) || b.anuncios - a.anuncios);
  return elegida ? { id: elegida[0], nombre: elegida[1].nombre } : null;
}

function nombreDestino(enlace: string | null): string | null {
  const dominio = enlace ? normalizarDominio(enlace) : null;
  if (!dominio) return null;
  if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(dominio)) return "WhatsApp";
  if (/(^|\.)instagram\.com$/.test(dominio)) return "Instagram";
  // Un formulario de Meta, Messenger o la propia página: no se distingue.
  if (/(^|\.)(fb\.me|fb\.com|facebook\.com|m\.me)$/.test(dominio)) return "Facebook o formulario de Meta";
  return dominio;
}

/* ----------------------------------------------------------- Proveedores */

class ErrorProveedor extends Error {
  constructor(readonly motivo: Exclude<Motivo, null>) {
    super(motivo);
  }
}

/** Nunca se loguea el error crudo: la clave de SerpApi va en la URL. */
export function fallo(error: unknown): Base {
  const motivo = error instanceof ErrorProveedor ? error.motivo : "fallo";
  return { estado: "no_consultado", motivo, fuente: null };
}

async function serpapi<T>(parametros: Record<string, string>): Promise<T> {
  const clave = process.env.SERPAPI_API_KEY;
  if (!clave) throw new ErrorProveedor("sin_clave");
  const url = `https://serpapi.com/search.json?${new URLSearchParams({ ...parametros, api_key: clave })}`;
  const respuesta = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(45_000) });
  if (respuesta.status === 401) throw new ErrorProveedor("clave_rechazada");
  if (respuesta.status === 429) throw new ErrorProveedor("sin_cupo");
  if (!respuesta.ok) throw new ErrorProveedor("fallo");
  const datos = (await respuesta.json()) as T & { error?: string };
  // "No devolvió resultados" viene como error con estado 200: no es una falla.
  if (datos.error && !/hasn't returned any results/i.test(datos.error)) {
    throw new ErrorProveedor(/run out of searches/i.test(datos.error) ? "sin_cupo" : "fallo");
  }
  return datos;
}

export async function apify<T = AnuncioMeta>(entrada: object, actor = ACTOR): Promise<T[]> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new ErrorProveedor("sin_clave");
  const respuesta = await fetch(
    `https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?timeout=75&maxTotalChargeUsd=${TOPE_USD}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(entrada),
      cache: "no-store",
      signal: AbortSignal.timeout(85_000),
    },
  );
  if (respuesta.status === 401) throw new ErrorProveedor("clave_rechazada");
  if (respuesta.status === 402 || respuesta.status === 403) throw new ErrorProveedor("sin_cupo");
  if (!respuesta.ok) throw new ErrorProveedor("fallo");
  const datos = (await respuesta.json()) as unknown;
  if (!Array.isArray(datos)) throw new ErrorProveedor("fallo");
  return datos as T[];
}

/** Lo que no se pudo consultar, en palabras del informe. */
export function avisosDeMercado(datos: DatosMercado): string[] {
  const partes: Array<[string, Base]> = [
    ["Anuncios en Google", datos.googleAds],
    ["Anuncios en Meta", datos.metaAds],
    ["Ficha de Google", datos.ficha],
    ...(datos.marca ? [["Anuncios sobre la marca", datos.marca] as [string, Base]] : []),
  ];
  return partes
    .filter(([, dato]) => dato.estado === "no_consultado")
    .map(([nombre]) => `${nombre}: no se pudo consultar la fuente pública en esta corrida. Queda a validar.`);
}
