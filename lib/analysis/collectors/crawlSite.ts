import "server-only";
import * as cheerio from "cheerio";

import { evaluarFragmentacion, numeroCanonico, type Fragmentacion } from "../fragmentacion";
import { detectContacto } from "./detectContacto";
import { detectTracking } from "./detectTracking";
import { fetchSite } from "./fetchSite";
import { destinosDeEtiqueta, inspectGtm, type GtmContenedor } from "./inspectGtm";

/** El recorrido del sitio: más allá de la home.
 *
 *  La home sola deja afuera lo que más pesa en algunos casos: fichas sin
 *  descripción, sitios aparte por proyecto, una medición distinta en cada uno.
 *  Esto baja las páginas del sitio (links internos + sitemap) y los sitios
 *  externos que enlaza, con los mismos detectores de la home, y anota por
 *  página y por dominio lo que encontró. No llama a Claude.
 *
 *  Los límites de siempre: HTML inicial, sin ejecutar JavaScript. Lo que no se
 *  detecta no es ausencia. Y hay topes: `cortado` dice si quedaron páginas sin
 *  leer, para que nadie escriba "en todo el sitio" cuando no fue así.
 *
 *  Un dominio enlazado NO es de la empresa porque sí: puede ser un socio, un
 *  proveedor o la agencia que hizo el sitio. `relacion` lo dice con evidencia. */

/** Tope de páginas del sitio principal. Alcanza para las secciones y las fichas
 *  de una PyME; un e-commerce grande queda muestreado (`cortado: true`). */
const MAX_PAGINAS = 30;
/** Sitios externos que se abren, y páginas de cada uno: la enlazada, la raíz y
 *  la versión con el nombre de la empresa (/acme), si otro de sus sitios la
 *  usa. Son versiones distintas, y pueden mandar la consulta a otro lado. */
const MAX_DOMINIOS = 6;
const MAX_PAGINAS_EXTERNAS = 3;
/** Terceros enlazados desde los sitios de proyecto cuya home se abre para ver
 *  si el WhatsApp que muestra ese sitio es el de ellos. */
const MAX_TERCEROS = 4;
const MAX_SITEMAPS = 8;
/** Etiquetas de Google cuyo archivo se abre para ver sus destinos. */
const MAX_ETIQUETAS = 8;
const CONCURRENCIA = 4;
/** Si robots.txt pide Crawl-delay, vamos más despacio. */
const CONCURRENCIA_SUAVE = 2;
/** Presupuesto de tiempo del recorrido del sitio principal. */
const TIEMPO_MAX_MS = 60_000;

export type PaginaRecorrida = {
  url: string;
  titulo: string | null;
  descripcion: string | null;
  h1: string | null;
  h1Total: number;
  /** Nombres de los campos del formulario de contacto; [] si no se detectó. */
  formulario: string[];
  whatsapp: string[];
};

export type RelacionDominio =
  | "principal"
  /** Comparte cuentas, etiquetas o WhatsApp con el principal, o es subdominio. */
  | "mismo_sistema"
  /** Se enlazan entre sí, sin nada más en común detectado. */
  | "enlace_mutuo"
  /** El sitio lo enlaza y no hay evidencia de que sea de la empresa. */
  | "solo_enlazado";

export type DominioRecorrido = {
  dominio: string;
  relacion: RelacionDominio;
  /** Por qué se le asignó esa relación, en texto. */
  evidencia: string | null;
  /** Páginas del sitio principal desde las que se llega (hasta 3). */
  enlazadoDesde: string[];
  /** false = no se pudo abrir desde nuestro servidor. No prueba que esté caído. */
  abierto: boolean;
  error: string | null;
  /** Cuentas de GA4 en el código de las páginas o en su etiqueta de Google. */
  ga4: string[];
  /** Cuentas de GA4 que están configuradas dentro de Tag Manager. Estar en el
   *  contenedor no prueba que se usen en este sitio. */
  ga4EnTagManager: string[];
  gtm: string[];
  /** Cuentas de Google Ads (AW-). */
  ads: string[];
  /** Píxeles de Meta en el código de las páginas. */
  pixeles: string[];
  pixelesEnTagManager: string[];
  whatsapp: string[];
  /** Hay un Tag Manager que no se pudo leer: puede cargar cuentas que no vemos. */
  tagManagerSinLeer: boolean;
  paginas: PaginaRecorrida[];
};

export type EnlaceRoto = { url: string; desde: string; motivo: string };

/** Quién recibe la consulta en una página de otro sitio de la empresa, según
 *  de quién es el WhatsApp que muestra. */
export type DestinoConsulta = {
  url: string;
  dominio: string;
  /** Muestra un número que también está en el sitio principal, como WhatsApp o
   *  como teléfono. */
  empresa: boolean;
  /** El dominio de otra empresa que publica ese mismo número en su home. */
  tercero: string | null;
  /** Números que no están ni en el sitio principal ni en el de un tercero. */
  sinIdentificar: number;
  /** El sitio principal enlaza a esta página. */
  enlazada: boolean;
};

export type Recorrido = {
  paginasLeidas: number;
  /** Quedaron páginas conocidas sin leer por el tope o por el tiempo. */
  cortado: boolean;
  /** El sitio principal va primero. */
  dominios: DominioRecorrido[];
  enlacesRotos: EnlaceRoto[];
  /** Conteos sobre las páginas leídas del sitio principal. */
  patrones: {
    sinH1: number;
    sinDescripcion: number;
    titulosRepetidos: Array<{ titulo: string; veces: number }>;
  };
  medicion: Fragmentacion;
  /** Solo páginas con WhatsApp de los otros sitios de la empresa. */
  consultas: DestinoConsulta[];
};

/** Plataformas que cualquier sitio enlaza. No son sitios de la empresa. */
const PLATAFORMAS =
  /(^|\.)(facebook|instagram|linkedin|twitter|x|youtube|youtu|tiktok|pinterest|tumblr|threads|vimeo|whatsapp|wa|t|telegram|google|goo|gstatic|googleapis|apple|spotify|bit|linktr|waze|calendly|mercadolibre|mercadopago|mercadoshops|zonaprop|argenprop|properati|tripadvisor|booking|issuu|behance|wordpress|wixsite|elementor|shopify|tiendanube|cloudflare|hubspot|typeform|mailchimp|canva|dropbox)\.(com|be|me|net|org|ee|gl|ly|co|app|page|es|link)(\.[a-z]{2})?$|\.gob\.ar$|\.gov\.ar$|(^|\.)w3\.org$/i;

/** Archivos y rutas que no son una página para leer. */
const NO_ES_PAGINA =
  /\.(pdf|jpe?g|png|gif|webp|svg|ico|zip|rar|docx?|xlsx?|pptx?|mp4|mp3|webm|css|js|json|xml|txt|woff2?)$|\/(wp-admin|wp-login|wp-json|wp-content|feed|cart|carrito|checkout|login|cdn-cgi)(\/|$)/i;

type PaginaLeida = {
  pagina: PaginaRecorrida;
  /** Los números de sus enlaces tel:. */
  telefonos: string[];
  ids: string[];
  /** Las etiquetas de Google que la página CARGA. Un AW- que solo aparece como
   *  destino de una conversión (`send_to`) no carga nada: no hereda las cuentas
   *  de esa etiqueta. */
  etiquetas: string[];
  pixeles: string[];
  internos: string[];
  externos: string[];
  malFormados: string[];
};

export async function crawlSite(inicio: string): Promise<Recorrido | null> {
  const limite = Date.now() + TIEMPO_MAX_MS;
  const home = await fetchSite(inicio, { soloPublico: true });
  if (!home.ok || !home.html) return null;

  const urlHome = new URL(home.finalUrl ?? inicio);
  const host = sinWww(urlHome.hostname);
  const robots = await leerRobots(urlHome.origin);
  const permitida = (url: URL) => robots.permite(url.pathname + url.search);

  const primera = leerHtml(home.html, urlHome);
  const leidas: PaginaLeida[] = [primera];
  const enlacesRotos: EnlaceRoto[] = primera.malFormados.map((url) => ({
    url,
    desde: urlHome.toString(),
    motivo: "enlace mal escrito",
  }));

  // Orden de lectura: lo que enlaza la home, después el sitemap repartido por
  // sección (si no, 46 noticias se comen el tope) y al final lo que aparezca.
  const vistas = new Set([clave(urlHome)]);
  const cola: Array<{ url: string; desde: string }> = [];
  const encolar = (url: string, desde: string) => {
    const parseada = new URL(url);
    if (vistas.has(clave(parseada)) || NO_ES_PAGINA.test(parseada.pathname) || !permitida(parseada)) return;
    vistas.add(clave(parseada));
    cola.push({ url, desde });
  };
  for (const url of primera.internos) encolar(url, urlHome.toString());
  for (const url of repartir(await leerSitemap(robots.sitemaps, urlHome))) encolar(url, "sitemap");

  const concurrencia = robots.pideCalma ? CONCURRENCIA_SUAVE : CONCURRENCIA;
  while (cola.length > 0 && leidas.length < MAX_PAGINAS && Date.now() < limite) {
    const tanda = cola.splice(0, Math.min(concurrencia, MAX_PAGINAS - leidas.length));
    const respuestas = await Promise.all(
      tanda.map(async (item) => ({ item, res: await fetchSite(item.url, { soloPublico: true }) })),
    );
    for (const { item, res } of respuestas) {
      if (res.status === 404 || res.status === 410) {
        enlacesRotos.push({ url: item.url, desde: item.desde, motivo: `responde ${res.status}` });
        continue;
      }
      if (!res.ok || !res.html) continue;
      const final = new URL(res.finalUrl ?? item.url);
      // Redirigió afuera: no es una página de este sitio. Si redirigió a otra
      // interna que ya está, sería la misma leída dos veces.
      if (sinWww(final.hostname) !== host) continue;
      if (clave(final) !== clave(new URL(item.url)) && vistas.has(clave(final))) continue;
      vistas.add(clave(final));

      const leida = leerHtml(res.html, final);
      leidas.push(leida);
      for (const url of leida.internos) encolar(url, final.toString());
      for (const url of leida.malFormados) {
        enlacesRotos.push({ url, desde: final.toString(), motivo: "enlace mal escrito" });
      }
    }
  }

  const externos = await leerExternos(leidas, host);
  const dominios = await armarDominios(leidas, externos, host);
  const paginas = dominios[0].paginas;

  return {
    paginasLeidas: leidas.length + externos.reduce((n, e) => n + e.leidas.length, 0),
    cortado: cola.length > 0,
    dominios,
    enlacesRotos: sinRepetir(enlacesRotos, (e) => e.url).slice(0, 12),
    patrones: {
      sinH1: paginas.filter((p) => p.h1Total === 0).length,
      sinDescripcion: paginas.filter((p) => !p.descripcion).length,
      titulosRepetidos: repetidos(paginas.map((p) => p.titulo)),
    },
    medicion: evaluarFragmentacion(dominios),
    consultas: await destinosDeConsulta(dominios, externos, leidas),
  };
}

/** Lo que se guarda de una página, con los mismos detectores que la home. */
export function leerHtml(html: string, base: URL): PaginaLeida {
  const $ = cheerio.load(html);
  const texto = (valor: string | undefined) => recortar((valor ?? "").replace(/\s+/g, " ").trim(), 160);
  const host = sinWww(base.hostname);
  const h1 = $("h1")
    .toArray()
    .map((el) => texto($(el).text()))
    .filter((t): t is string => t !== null);

  const internos = new Set<string>();
  const externos = new Set<string>();
  const malFormados = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = ($(el).attr("href") ?? "").trim();
    // http://2914701368: un teléfono escrito como si fuera un sitio.
    if (/^https?:\/\/\+?\d{6,}\/?$/i.test(href)) {
      malFormados.add(href);
      return;
    }
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      return;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    url.hash = "";
    if (sinWww(url.hostname) !== host) {
      if (!PLATAFORMAS.test(sinWww(url.hostname))) externos.add(url.toString());
      return;
    }
    // Con query es casi siempre un filtro de la misma página.
    if (!url.search) internos.add(url.toString());
  });

  const tracking = detectTracking(html);
  const contacto = detectContacto(html);

  return {
    pagina: {
      url: base.toString(),
      titulo: texto($("head title").first().text()),
      descripcion: texto($('meta[name="description"]').first().attr("content")),
      h1: h1[0] ?? null,
      h1Total: h1.length,
      formulario: contacto.camposFormulario.map((campo) => campo.nombre).slice(0, 10),
      whatsapp: contacto.whatsappNumeros,
    },
    telefonos: contacto.telefonos.map((t) => t.replace(/\D/g, "")),
    // En 30 páginas cualquier código que empiece con "G-" aparece alguna vez:
    // acá se pide la forma real de una cuenta (8+ caracteres, con algún número).
    ids: tracking.ids.filter((id) => !id.startsWith("G-") || /^G-(?=.*\d)[A-Z0-9]{8,12}$/.test(id)),
    etiquetas: unicos(
      [...html.matchAll(/gtag\/js\?id=((?:G|AW)-[A-Z0-9]+)|["']config["']\s*,\s*["']((?:G|AW)-[A-Z0-9]+)/g)].map((m) => m[1] ?? m[2]),
    ),
    pixeles: tracking.metaPixelIds,
    internos: [...internos],
    externos: [...externos],
    malFormados: [...malFormados],
  };
}

type Externo = {
  host: string;
  /** Las páginas de ese sitio a las que enlaza el principal. */
  enlazadas: string[];
  desde: string[];
  /** Enlazado desde casi todas las páginas: suele ser el crédito del pie. */
  enTodoElSitio: boolean;
  leidas: PaginaLeida[];
  error: string | null;
};

/** Abre los sitios externos que enlaza el principal. */
async function leerExternos(principal: PaginaLeida[], host: string): Promise<Externo[]> {
  const porHost = new Map<string, { urls: Set<string>; desde: Set<string> }>();
  for (const { pagina, externos } of principal) {
    for (const url of externos) {
      const h = sinWww(new URL(url).hostname);
      const item = porHost.get(h) ?? { urls: new Set(), desde: new Set() };
      item.urls.add(url);
      item.desde.add(pagina.url);
      porHost.set(h, item);
    }
  }

  const candidatos = [...porHost].map(([h, { urls, desde }]) => ({
    host: h,
    urls: [...urls],
    desde: [...desde],
    enTodoElSitio: principal.length >= 4 && desde.size / principal.length > 0.6,
  }));
  // Primero los subdominios propios y los que se enlazan desde una ficha puntual.
  const peso = (c: (typeof candidatos)[number]) =>
    c.host.endsWith(`.${host}`) ? 0 : c.enTodoElSitio ? 2 : 1;
  candidatos.sort((a, b) => peso(a) - peso(b));

  // "proyecto.com/acme" es la versión de la empresa; "proyecto.com" puede ser
  // la de quien lo vende. Se prueba en los demás solo si alguno la usa.
  const version = `/${host.split(".")[0]}`;
  const usaVersion = candidatos.some((c) => c.urls.some((u) => new URL(u).pathname.replace(/\/+$/, "") === version));

  return Promise.all(
    candidatos.slice(0, MAX_DOMINIOS).map(async ({ host: h, urls, desde, enTodoElSitio }) => {
      const objetivos = sinRepetir(
        [urls[0], new URL("/", urls[0]).toString(), ...(usaVersion ? [new URL(version, urls[0]).toString()] : [])],
        (u) => clave(new URL(u)),
      );
      const respuestas = await Promise.all(
        objetivos.slice(0, MAX_PAGINAS_EXTERNAS).map((url) => fetchSite(url, { soloPublico: true })),
      );
      const leidas = respuestas.flatMap((res, i) => {
        if (!res.ok || !res.html) return [];
        const final = new URL(res.finalUrl ?? objetivos[i]);
        // Si redirige a otro dominio (incluido el principal), no es un sitio aparte.
        return sinWww(final.hostname) === h ? [leerHtml(res.html, final)] : [];
      });
      return {
        host: h,
        enlazadas: urls.map((u) => clave(new URL(u))),
        desde,
        enTodoElSitio,
        leidas: sinRepetir(leidas, (l) => clave(new URL(l.pagina.url))),
        error: leidas.length > 0 ? null : (respuestas.find((r) => r.error)?.error ?? "Redirige a otro sitio"),
      };
    }),
  );
}

async function armarDominios(
  principal: PaginaLeida[],
  externos: Externo[],
  host: string,
): Promise<DominioRecorrido[]> {
  const grupos = [{ host, leidas: principal }, ...externos];

  // Cada contenedor y cada etiqueta se bajan una sola vez aunque los carguen
  // varios dominios.
  const todas = grupos.flatMap((g) => g.leidas);
  const [contenedores, destinos] = await Promise.all([
    // inspectGtm tiene su propio tope por llamada, pensado para una página.
    Promise.all(unicos(todas.flatMap((l) => l.ids.filter((id) => id.startsWith("GTM-")))).slice(0, MAX_ETIQUETAS).map((id) => inspectGtm([id]))).then(
      (listas) => new Map<string, GtmContenedor>(listas.flat().map((c) => [c.id, c])),
    ),
    Promise.all(
      unicos(todas.flatMap((l) => l.etiquetas))
        .slice(0, MAX_ETIQUETAS)
        .map(async (id) => [id, await destinosDeEtiqueta(id)] as const),
    ).then((pares) => new Map(pares)),
  ]);

  const base = grupos.map(({ host: h, leidas }) => {
    const propios = leidas.flatMap((l) => l.ids);
    const conDestinos = [
      ...propios,
      ...leidas.flatMap((l) => l.etiquetas).flatMap((id) => destinos.get(id) ?? []),
    ];
    const gtm = unicos(propios.filter((id) => id.startsWith("GTM-")));
    const cargados = gtm.map((id) => contenedores.get(id));
    const ga4 = unicos(conDestinos.filter((id) => id.startsWith("G-")));
    const pixeles = unicos(leidas.flatMap((l) => l.pixeles));
    return {
      dominio: h,
      ga4,
      ga4EnTagManager: unicos(cargados.flatMap((c) => c?.ga4Ids ?? [])).filter((id) => !ga4.includes(id)),
      gtm,
      ads: unicos([...conDestinos.filter((id) => id.startsWith("AW-")), ...cargados.flatMap((c) => c?.adsIds ?? [])]),
      pixeles,
      pixelesEnTagManager: unicos(cargados.flatMap((c) => c?.metaPixelIds ?? [])).filter((id) => !pixeles.includes(id)),
      whatsapp: sinRepetir(leidas.flatMap((l) => l.pagina.whatsapp), numeroCanonico),
      tagManagerSinLeer: cargados.some((c) => !c?.leido),
      paginas: leidas.map((l) => l.pagina),
    };
  });

  const [propio, ...otros] = base;
  return [
    { ...propio, relacion: "principal", evidencia: null, enlazadoDesde: [], abierto: true, error: null },
    ...otros.map((dominio, i): DominioRecorrido => {
      const externo = externos[i];
      const relacion = relacionar(dominio, propio, externo, host);
      return {
        ...dominio,
        // Las cuentas de un sitio sin relación probada son datos de un tercero:
        // no se guardan ni llegan al modelo.
        ...(relacion.relacion === "solo_enlazado" ? SIN_CUENTAS : {}),
        ...relacion,
        enlazadoDesde: externo.desde.slice(0, 3),
        abierto: externo.leidas.length > 0,
        error: externo.error,
      };
    }),
  ];
}

/** De quién es el WhatsApp de cada página. Que sea de otra empresa solo se dice
 *  con prueba: el mismo número publicado en la home de esa empresa. */
async function destinosDeConsulta(
  dominios: DominioRecorrido[],
  externos: Externo[],
  principal: PaginaLeida[],
): Promise<DestinoConsulta[]> {
  const propios = new Set(dominios.filter((d) => d.relacion !== "solo_enlazado").map((d) => d.dominio));
  // También los que publica como teléfono: en ABV el de ventas está en su sitio
  // con tel: y en los de las obras como WhatsApp, y salía "sin identificar".
  const deLaEmpresa = new Set([...dominios[0].whatsapp, ...principal.flatMap((l) => l.telefonos)].map(numeroCanonico));
  const sitios = externos.filter((e) => dominios.some((d) => d.dominio === e.host && d.relacion === "mismo_sistema"));
  const ajenos = (l: PaginaLeida) => l.pagina.whatsapp.map(numeroCanonico).filter((n) => !deLaEmpresa.has(n));

  // Los más enlazados primero: quien vende los proyectos está en varios.
  const menciones = new Map<string, number>();
  for (const sitio of sitios) {
    const hosts = sitio.leidas.filter((l) => ajenos(l).length > 0).flatMap((l) => l.externos.map((u) => sinWww(new URL(u).hostname)));
    for (const h of new Set(hosts)) if (!propios.has(h)) menciones.set(h, (menciones.get(h) ?? 0) + 1);
  }
  const candidatos = [...menciones].sort((a, b) => b[1] - a[1]).slice(0, MAX_TERCEROS);
  const numeros = await Promise.all(
    candidatos.map(async ([h]) => {
      const res = await fetchSite(`https://${h}/`, { soloPublico: true });
      return [h, res.ok && res.html ? detectContacto(res.html).whatsappNumeros.map(numeroCanonico) : []] as const;
    }),
  );

  return sitios.flatMap((sitio) =>
    sitio.leidas
      .filter((l) => l.pagina.whatsapp.length > 0)
      .map((l): DestinoConsulta => {
        const otros = [...new Set(ajenos(l))];
        const tercero = numeros.find(([, suyos]) => suyos.some((n) => otros.includes(n)));
        return {
          url: l.pagina.url,
          dominio: sitio.host,
          empresa: l.pagina.whatsapp.some((n) => deLaEmpresa.has(numeroCanonico(n))),
          tercero: tercero?.[0] ?? null,
          sinIdentificar: otros.filter((n) => !tercero?.[1].includes(n)).length,
          enlazada: sitio.enlazadas.includes(clave(new URL(l.pagina.url))),
        };
      }),
  );
}

const SIN_CUENTAS = {
  ga4: [],
  ga4EnTagManager: [],
  gtm: [],
  ads: [],
  pixeles: [],
  pixelesEnTagManager: [],
  whatsapp: [],
  tagManagerSinLeer: false,
};

type Cuentas = Pick<DominioRecorrido, "dominio" | "ga4" | "gtm" | "ads" | "pixeles" | "whatsapp">;

function relacionar(
  dominio: Cuentas,
  propio: Cuentas,
  externo: Externo,
  host: string,
): Pick<DominioRecorrido, "relacion" | "evidencia"> {
  if (dominio.dominio.endsWith(`.${host}`)) {
    return { relacion: "mismo_sistema", evidencia: "es un subdominio del sitio principal" };
  }
  const telefonos = new Set(propio.whatsapp.map(numeroCanonico));
  const comparte = [
    comunes(dominio.ga4, propio.ga4) && "la cuenta de Analytics",
    comunes(dominio.gtm, propio.gtm) && "el contenedor de Tag Manager",
    comunes(dominio.ads, propio.ads) && "la cuenta de Google Ads",
    comunes(dominio.pixeles, propio.pixeles) && "el píxel de Meta",
    dominio.whatsapp.some((n) => telefonos.has(numeroCanonico(n))) && "el número de WhatsApp",
  ].filter((t): t is string => typeof t === "string");
  if (comparte.length > 0) {
    return { relacion: "mismo_sistema", evidencia: `comparte con el sitio principal ${comparte.join(", ")}` };
  }

  const vuelve = externo.leidas.some((l) => l.externos.some((url) => sinWww(new URL(url).hostname) === host));
  return vuelve && !externo.enTodoElSitio
    ? { relacion: "enlace_mutuo", evidencia: "los dos sitios se enlazan entre sí" }
    : { relacion: "solo_enlazado", evidencia: null };
}

/* ------------------------------------------------------ robots y sitemap */

type Robots = { permite: (ruta: string) => boolean; sitemaps: string[]; pideCalma: boolean };

async function leerRobots(origen: string): Promise<Robots> {
  const res = await fetchSite(`${origen}/robots.txt`, { soloPublico: true, tipos: /text\/plain/i });
  return analizarRobots(res.ok ? (res.html ?? "") : "");
}

/** Las reglas para cualquier robot ("User-agent: *"). Gana la más larga, como
 *  en el estándar; a igual largo, permite. */
export function analizarRobots(contenido: string): Robots {
  const reglas: Array<{ largo: number; permite: boolean; patron: RegExp }> = [];
  const sitemaps: string[] = [];
  let pideCalma = false;
  let aplica = false;
  let enAgentes = false;

  for (const linea of contenido.split(/\r?\n/)) {
    const [, campoCrudo, valor] = linea.replace(/#.*$/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
    if (!campoCrudo) continue;
    const campo = campoCrudo.toLowerCase();
    if (campo === "sitemap") {
      sitemaps.push(valor);
      continue;
    }
    if (campo === "user-agent") {
      // Varios user-agent seguidos comparten las reglas que vienen después.
      aplica = (enAgentes && aplica) || valor === "*";
      enAgentes = true;
      continue;
    }
    enAgentes = false;
    if (!aplica) continue;
    if (campo === "crawl-delay") pideCalma = true;
    if ((campo === "disallow" || campo === "allow") && valor) {
      const fin = valor.endsWith("$");
      const cuerpo = (fin ? valor.slice(0, -1) : valor)
        .split("*")
        .map((parte) => parte.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
        .join(".*");
      reglas.push({ largo: valor.length, permite: campo === "allow", patron: new RegExp(`^${cuerpo}${fin ? "$" : ""}`) });
    }
  }

  reglas.sort((a, b) => b.largo - a.largo || Number(b.permite) - Number(a.permite));
  return { permite: (ruta) => reglas.find((r) => r.patron.test(ruta))?.permite ?? true, sitemaps, pideCalma };
}

/** Las URLs del sitemap del propio sitio. Sigue un nivel de índice. */
async function leerSitemap(declarados: string[], home: URL): Promise<string[]> {
  const leer = async (url: string) => {
    const res = await fetchSite(url, { soloPublico: true, tipos: /xml|text\/plain/i });
    if (!res.ok || !res.html) return { urls: [] as string[], esIndice: false };
    const urls = [...res.html.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/gi)].map((m) =>
      m[1].replace(/&amp;/g, "&"),
    );
    return { urls, esIndice: /<sitemapindex/i.test(res.html) };
  };

  const raices = declarados.length > 0 ? declarados.slice(0, 2) : [`${home.origin}/sitemap.xml`];
  const primeras = await Promise.all(raices.map(leer));
  const hijos = primeras.filter((s) => s.esIndice).flatMap((s) => s.urls).slice(0, MAX_SITEMAPS);
  const segundas = await Promise.all(hijos.map(leer));

  const host = sinWww(home.hostname);
  return [...primeras.filter((s) => !s.esIndice), ...segundas]
    .flatMap((s) => s.urls)
    .filter((url) => {
      try {
        const u = new URL(url);
        return sinWww(u.hostname) === host && !u.search;
      } catch {
        return false;
      }
    });
}

/** Una URL de cada sección por vuelta, para leer de todas y no de una sola. */
function repartir(urls: string[]): string[] {
  const secciones = new Map<string, string[]>();
  for (const url of urls) {
    const partes = new URL(url).pathname.split("/").filter(Boolean);
    const seccion = partes.length > 1 ? partes[0] : "";
    secciones.set(seccion, [...(secciones.get(seccion) ?? []), url]);
  }
  const salida: string[] = [];
  const listas = [...secciones.values()];
  for (let i = 0; salida.length < urls.length; i += 1) {
    for (const lista of listas) if (lista[i]) salida.push(lista[i]);
  }
  return salida;
}

/* ------------------------------------------------------------ utilidades */

const sinWww = (host: string) => host.toLowerCase().replace(/^www\./, "");
const clave = (url: URL) => `${sinWww(url.hostname)}${url.pathname.replace(/\/+$/, "")}`;
const unicos = (valores: string[]) => [...new Set(valores)].sort();
const comunes = (a: string[], b: string[]) => a.some((valor) => b.includes(valor));

function sinRepetir<T>(items: T[], de: (item: T) => string): T[] {
  return [...new Map([...items].reverse().map((item) => [de(item), item])).values()].reverse();
}

function repetidos(titulos: Array<string | null>): Array<{ titulo: string; veces: number }> {
  const conteo = new Map<string, number>();
  for (const titulo of titulos) if (titulo) conteo.set(titulo, (conteo.get(titulo) ?? 0) + 1);
  return [...conteo]
    .filter(([, veces]) => veces > 1)
    .map(([titulo, veces]) => ({ titulo, veces }))
    .sort((a, b) => b.veces - a.veces)
    .slice(0, 5);
}

function recortar(texto: string, largo: number): string | null {
  if (!texto) return null;
  return texto.length > largo ? `${texto.slice(0, largo)}…` : texto;
}
