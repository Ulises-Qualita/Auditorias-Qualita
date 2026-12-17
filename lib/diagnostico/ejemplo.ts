import "server-only";

import type { SiteFacts } from "@/lib/analysis/collect";
import { completarActivos, completarCaptacion } from "@/lib/analysis/completar";
import { buildMockOutput } from "@/lib/analysis/mock";
import type { CompanyForAnalysis } from "@/lib/analysis/prompt";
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
  warnings: [
    "Velocidad de carga del sitio: no se midió (informe de ejemplo).",
  ],
};

/** El informe ficticio con la misma forma que lee /d/[token]. */
export function informeDeEjemplo() {
  const output = buildMockOutput(EMPRESA_EJEMPLO, FACTS_EJEMPLO);
  const scores = computeScores(output);
  const results = {
    ...output,
    activos: completarActivos(output.activos, FACTS_EJEMPLO, [], 0),
    captacion: completarCaptacion(output.captacion, []),
    analysis_source: "mock" as const,
    facts: FACTS_EJEMPLO,
    a_validar: FACTS_EJEMPLO.warnings,
    lecturas: [],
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
