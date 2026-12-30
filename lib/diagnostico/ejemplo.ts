import "server-only";

import type { SiteFacts } from "@/lib/analysis/collect";
import { completarActivos, completarCaptacion } from "@/lib/analysis/completar";
import { buildMockOutput } from "@/lib/analysis/mock";
import type { CompanyForAnalysis } from "@/lib/analysis/prompt";
import type { BloqueMarca } from "@/lib/analysis/marcaSchema";
import { computeScores } from "@/lib/analysis/score";

/** Una auditoría FICTICIA, para el mail de prueba de la consola y su link
 *  (/d/ejemplo). No toca la base: se arma en memoria con el mismo mock que
 *  usa ANALYSIS_MODE=mock, sobre hechos inventados de una empresa que no
 *  existe. Así se puede probar el envío sin crear leads ni gastar en Claude. */

export const EMPRESA_EJEMPLO: CompanyForAnalysis = {
  name: "Metalúrgica Ejemplo",
  website: "https://www.metalurgica-ejemplo.com.ar",
  industry: "Industria metalúrgica",
  province: "Bahía Blanca, Buenos Aires",
  competidores: [],
};

const DOMINIO = "metalurgica-ejemplo.com.ar";
const URL_FINAL = `https://www.${DOMINIO}/`;

const FACTS_EJEMPLO: SiteFacts = {
  collectVersion: "collect-1.5.0",
  collectedAt: "2026-12-01T12:00:00.000Z",
  inputUrl: URL_FINAL,
  finalUrl: URL_FINAL,
  domain: DOMINIO,
  fetch: {
    ok: true,
    finalUrl: URL_FINAL,
    redirected: false,
    status: 200,
    html: null,
    contentType: "text/html",
    elapsedMs: 820,
    error: null,
  },
  seo: {
    title: "Inicio",
    titleLength: 6,
    metaDescription: null,
    metaDescriptionLength: 0,
    h1Count: 2,
    h1Texts: ["Bienvenidos", "Calidad y experiencia"],
    htmlLang: "es",
    canonical: null,
    urlsInternas: [
      { href: "/productos", slug: "productos", descriptiva: true, motivo: null },
      { href: "/?page_id=12", slug: "?page_id=12", descriptiva: false, motivo: "parámetro numérico" },
      { href: "/contacto", slug: "contacto", descriptiva: true, motivo: null },
    ],
    urlsInternasTotal: 3,
    urlsCripticas: 1,
  },
  tracking: {
    ga4: true,
    gtm: false,
    metaPixel: false,
    googleAdsConversion: false,
    universalAnalyticsLegacy: false,
    ids: ["G-EJEMPLO123"],
    metaPixelIds: [],
    algunTagPresente: true,
    viaGtm: null,
    contenedoresGtm: [],
  },
  tech: {
    cms: "WordPress",
    pageBuilder: "Elementor",
    ecommerce: null,
    libraries: [{ nombre: "jQuery", version: "1.12.4", desactualizada: true }],
    evidencia: [],
  },
  contacto: {
    estado: "detectado",
    estados: {
      telefono: "detectado",
      mail: "no_detectado_html_inicial",
      whatsapp: "detectado",
      formulario: "no_detectado_html_inicial",
    },
    motivo: null,
    senalesJs: [],
    telefonoTocable: true,
    telefonos: ["+54 291 400-0000"],
    mailPublicado: false,
    mails: [],
    whatsapp: true,
    whatsappNumeros: [],
    formulario: false,
    formulariosTotal: 0,
    formulariosSinForm: 0,
    whatsappEvidencia: "boton",
    camposFormulario: [],
    viasTotal: 2,
    contactoEnMenu: true,
  },
  dmarc: {
    domain: DOMINIO,
    exists: false,
    policy: null,
    subdomainPolicy: null,
    pct: null,
    record: null,
    error: null,
  },
  recorrido: null,
  pageSpeed: {
    disponible: false,
    strategy: "mobile",
    performance: null,
    puntajes: null,
    fcpMs: null,
    lcpMs: null,
    cls: null,
    tbtMs: null,
    speedIndexMs: null,
    medidoEn: null,
    crux: null,
    mejoras: [],
    motivo: "Informe de ejemplo: la velocidad no se mide.",
  },
  instagram: {
    estado: "visto",
    motivo: null,
    fuente: "https://www.instagram.com/metalurgica.ejemplo/",
    usuario: "metalurgica.ejemplo",
    consultadoEn: "2026-12-01T12:00:00.000Z",
    nombre: "Metalúrgica Ejemplo",
    bio: null,
    link: URL_FINAL,
    seguidores: 2140,
    seguidos: 318,
    publicaciones: 186,
    privado: false,
    posts: [],
    ritmo: null,
  },
  warnings: [
    "Velocidad de carga del sitio: no se midió (informe de ejemplo).",
  ],
};

/** El informe ficticio con la misma forma que lee /d/[token]. */
/** Un rectángulo de color en el lugar de cada foto: la empresa no existe. */
const mancha = (a: string, b: string, alto = 275) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 ${alto}"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="220" height="${alto}" fill="url(#g)"/></svg>`)}`;

const MARCA_EJEMPLO: BloqueMarca = {
  marca: {
    titulo: "El sitio habla de fábrica; el Instagram, de saludos y feriados",
    aspectos: [
      { aspecto: "mensaje", estado: "no_coincide", lectura: "El sitio promete estructuras metálicas para industria. La bio dice \"Calidad y compromiso\" y no nombra qué fabrica ni para quién." },
      { aspecto: "imagen", estado: "a_medias", lectura: "El logo es el mismo en los dos lados, pero las placas usan otros colores y otra tipografía en cada publicación." },
      { aspecto: "voz", estado: "coincide", lectura: "En los dos habla de usted y en tono técnico. Es coherente con quien compra: el jefe de planta." },
    ],
    conclusion: "Quien llega al sitio desde Instagram siente que cambió de empresa. Primero hay que unificar la bio con lo que promete la home.",
  },
  instagram: {
    titulo: "Las obras terminadas son lo mejor de la cuenta y lo que menos aparece",
    temas: [
      { nombre: "Saludos y efemérides", cantidad: 6 },
      { nombre: "Producto en taller", cantidad: 4 },
      { nombre: "Obras terminadas", cantidad: 2 },
    ],
    funciona: ["Las dos obras muestran el antes y el después, con el nombre del cliente: es la mejor prueba de lo que hace."],
    cambiar: [
      "Reemplazar los saludos por obras: qué pidió el cliente, qué se fabricó y en qué plazo.",
      "Decir en la bio qué fabrica, para qué industria y desde dónde entrega.",
      "Cerrar cada publicación con un pedido concreto: \"Mandanos el plano por WhatsApp\".",
    ],
    conclusion: "La cuenta está activa, pero no muestra el trabajo. Con las obras adelante pasa a respaldar cada presupuesto que manda ventas.",
  },
  perfil: {
    usuario: "metalurgica.ejemplo",
    nombre: "Metalúrgica Ejemplo",
    bio: "Calidad y compromiso desde 1985\nBahía Blanca",
    avatar: mancha("#252851", "#4a54c4", 220),
  },
  captura: mancha("#eaeaf2", "#a0a2b6", 440),
  miniaturas: Array.from({ length: 12 }, (_, i) => mancha(["#252851", "#6b6d86", "#8d8fa6"][i % 3], ["#a0a2b6", "#4a54c4", "#d8b8e4"][i % 3])),
  leidas: 12,
  ritmo: { ultimos30: 5, esMinimo: false, diasDesdeUltima: 9 },
};

export function informeDeEjemplo() {
  const output = buildMockOutput(EMPRESA_EJEMPLO, FACTS_EJEMPLO);
  const scores = computeScores(output);
  const results = {
    ...output,
    activos: completarActivos(output.activos, FACTS_EJEMPLO),
    captacion: completarCaptacion(output.captacion, [], []),
    analysis_source: "mock" as const,
    facts: FACTS_EJEMPLO,
    a_validar: FACTS_EJEMPLO.warnings,
    lecturas: [],
    marca: MARCA_EJEMPLO,
  };

  return {
    score: scores.score_general,
    informe: {
      status: "preliminary",
      score_general: scores.score_general,
      score_infra: scores.score_infra,
      score_marca: scores.score_marca,
      created_at: FACTS_EJEMPLO.collectedAt,
      results,
      company: {
        name: EMPRESA_EJEMPLO.name,
        industry: EMPRESA_EJEMPLO.industry,
        province: EMPRESA_EJEMPLO.province,
      },
    },
  };
}
