import { z } from "zod";

import { diagnosticResults } from "@/lib/diagnostico/results";

/** El contrato de lectura de `results` para la vista INTERNA.
 *
 *  `lib/diagnostico/results.ts` descarta `facts` a propósito: el informe
 *  público no debe recibir el blob de evidencia (incluye el listado completo
 *  de URLs internas del sitio). Acá pasa lo contrario —el equipo tiene que
 *  poder auditar de dónde salió cada afirmación— así que se declara aparte en
 *  vez de aflojar el esquema del cliente.
 *
 *  Todo es opcional y los objetos son `loose`: un results viejo, de una
 *  versión anterior del método, tiene que seguir abriéndose. La consola
 *  muestra lo que hay y calla lo que falta; nunca rompe. */

const url = z.object({
  href: z.string(),
  slug: z.string(),
  descriptiva: z.boolean(),
  motivo: z.string().nullish(),
});

const estadoDeteccion = z.enum(["detectado", "no_detectado_html_inicial", "no_verificable"]);

/** Exportado para `lib/diagnostico/hechos.ts`, que proyecta de acá lo poco que
 *  el informe público puede mostrar. El esquema completo no sale de servidor. */
export const facts = z.looseObject({
  collectVersion: z.string().nullish(),
  collectedAt: z.string().nullish(),
  inputUrl: z.string().nullish(),
  finalUrl: z.string().nullish(),
  domain: z.string().nullish(),

  fetch: z
    .looseObject({
      ok: z.boolean().nullish(),
      finalUrl: z.string().nullish(),
      redirected: z.boolean().nullish(),
      status: z.number().nullish(),
      contentType: z.string().nullish(),
      elapsedMs: z.number().nullish(),
      error: z.string().nullish(),
    })
    .nullish(),

  seo: z
    .looseObject({
      title: z.string().nullish(),
      titleLength: z.number().nullish(),
      metaDescription: z.string().nullish(),
      metaDescriptionLength: z.number().nullish(),
      h1Count: z.number().nullish(),
      h1Texts: z.array(z.string()).nullish(),
      htmlLang: z.string().nullish(),
      canonical: z.string().nullish(),
      urlsInternas: z.array(url).nullish(),
      urlsInternasTotal: z.number().nullish(),
      urlsCripticas: z.number().nullish(),
    })
    .nullish(),

  contacto: z
    .looseObject({
      // Tres estados desde collect-1.2.0; los informes viejos no los traen.
      estado: z.string().nullish(),
      estados: z
        .object({
          telefono: estadoDeteccion,
          mail: estadoDeteccion,
          whatsapp: estadoDeteccion,
          formulario: estadoDeteccion,
        })
        .nullish(),
      motivo: z.string().nullish(),
      senalesJs: z.array(z.string()).nullish(),
      telefonoTocable: z.boolean().nullish(),
      telefonos: z.array(z.string()).nullish(),
      mailPublicado: z.boolean().nullish(),
      mails: z.array(z.string()).nullish(),
      whatsapp: z.boolean().nullish(),
      formulario: z.boolean().nullish(),
      formulariosTotal: z.number().nullish(),
      camposFormulario: z
        .array(z.looseObject({ nombre: z.string().nullish(), tipo: z.string().nullish() }))
        .nullish(),
      viasTotal: z.number().nullish(),
      contactoEnMenu: z.boolean().nullish(),
    })
    .nullish(),

  tracking: z
    .looseObject({
      ga4: z.boolean().nullish(),
      gtm: z.boolean().nullish(),
      metaPixel: z.boolean().nullish(),
      googleAdsConversion: z.boolean().nullish(),
      universalAnalyticsLegacy: z.boolean().nullish(),
      ids: z.array(z.string()).nullish(),
      metaPixelIds: z.array(z.string()).nullish(),
      algunTagPresente: z.boolean().nullish(),
    })
    .nullish(),

  tech: z
    .looseObject({
      cms: z.string().nullish(),
      pageBuilder: z.string().nullish(),
      ecommerce: z.string().nullish(),
      libraries: z
        .array(
          z.looseObject({
            nombre: z.string(),
            version: z.string().nullish(),
            desactualizada: z.boolean().nullish(),
          }),
        )
        .nullish(),
      evidencia: z.array(z.string()).nullish(),
    })
    .nullish(),

  dmarc: z
    .looseObject({
      domain: z.string().nullish(),
      exists: z.boolean().nullish(),
      policy: z.string().nullish(),
      subdomainPolicy: z.string().nullish(),
      pct: z.number().nullish(),
      record: z.string().nullish(),
      error: z.string().nullish(),
    })
    .nullish(),

  pageSpeed: z
    .looseObject({
      disponible: z.boolean().nullish(),
      strategy: z.string().nullish(),
      performance: z.number().nullish(),
      // Desde collect-1.5.0: las 4 categorías y las mejoras.
      puntajes: z
        .looseObject({
          rendimiento: z.number().nullish(),
          accesibilidad: z.number().nullish(),
          practicas: z.number().nullish(),
          seo: z.number().nullish(),
        })
        .nullish(),
      fcpMs: z.number().nullish(),
      lcpMs: z.number().nullish(),
      cls: z.number().nullish(),
      tbtMs: z.number().nullish(),
      speedIndexMs: z.number().nullish(),
      mejoras: z
        .array(
          z.looseObject({
            id: z.string(),
            categoria: z.enum(["rendimiento", "accesibilidad", "practicas", "seo"]),
            titulo: z.string(),
            valor: z.string().nullish(),
            puntaje: z.number().nullish(),
            ahorroKb: z.number().nullish(),
            impacto: z.number().nullish(),
          }),
        )
        .nullish(),
      medidoEn: z.string().nullish(),
      // Desde collect-1.4.0. Los informes anteriores no lo traen.
      crux: z
        .looseObject({
          categoria: z.string().nullish(),
          deTodoElDominio: z.boolean().nullish(),
          lcpMs: z.number().nullish(),
          lcpCategoria: z.string().nullish(),
          inpMs: z.number().nullish(),
          inpCategoria: z.string().nullish(),
          cls: z.number().nullish(),
          clsCategoria: z.string().nullish(),
        })
        .nullish(),
      motivo: z.string().nullish(),
    })
    .nullish(),

  // Desde collect-1.6.0. Los informes anteriores no lo traen.
  recorrido: z
    .looseObject({
      paginasLeidas: z.number(),
      cortado: z.boolean(),
      dominios: z.array(
        z.looseObject({
          dominio: z.string(),
          relacion: z.enum(["principal", "mismo_sistema", "enlace_mutuo", "solo_enlazado"]),
          evidencia: z.string().nullish(),
          abierto: z.boolean(),
          error: z.string().nullish(),
          ga4: z.array(z.string()),
          ga4EnTagManager: z.array(z.string()),
          gtm: z.array(z.string()),
          ads: z.array(z.string()),
          pixeles: z.array(z.string()),
          pixelesEnTagManager: z.array(z.string()),
          whatsapp: z.array(z.string()),
          tagManagerSinLeer: z.boolean(),
          paginas: z.array(z.looseObject({ url: z.string() })),
        }),
      ),
      enlacesRotos: z.array(z.looseObject({ url: z.string(), desde: z.string(), motivo: z.string() })),
      patrones: z.looseObject({ sinH1: z.number(), sinDescripcion: z.number() }),
      medicion: z.looseObject({
        sitiosComparados: z.number(),
        ga4Separadas: z.boolean(),
        pixelesSeparados: z.boolean(),
        ga4Distintas: z.number(),
        pixelesDistintos: z.number(),
        whatsappDistintos: z.number(),
      }),
      // Desde collect-1.7.0.
      consultas: z
        .array(
          z.looseObject({
            url: z.string(),
            dominio: z.string(),
            empresa: z.boolean(),
            tercero: z.string().nullable(),
            sinIdentificar: z.number(),
            enlazada: z.boolean(),
          }),
        )
        .nullish(),
    })
    .nullish(),

  // Desde analysis-2.11.0.
  instagram: z
    .looseObject({
      estado: z.string(),
      seguidores: z.number().nullish(),
      seguidos: z.number().nullish(),
      publicaciones: z.number().nullish(),
      link: z.string().nullish(),
    })
    .nullish(),

  // Desde analysis-2.5.0.
  mercado: z
    .looseObject({
      googleAds: z.looseObject({
        estado: z.string(),
        motivo: z.string().nullish(),
        fuente: z.string().nullish(),
        ultimos30: z.number().nullish(),
        historicos: z.number().nullish(),
        anunciante: z.string().nullish(),
      }),
      metaAds: z.looseObject({
        estado: z.string(),
        motivo: z.string().nullish(),
        fuente: z.string().nullish(),
        activos: z.number().nullish(),
        pagina: z.string().nullish(),
      }),
      ficha: z.looseObject({
        estado: z.string(),
        motivo: z.string().nullish(),
        fuente: z.string().nullish(),
        rating: z.number().nullish(),
        resenas: z.number().nullish(),
      }),
      // Desde mercado-1.1.0.
      marca: z
        .looseObject({
          estado: z.string(),
          motivo: z.string().nullish(),
          busquedas: z.array(
            z.looseObject({
              termino: z.string(),
              estado: z.string(),
              anunciantes: z.array(
                z.looseObject({ nombre: z.string(), dominio: z.string(), propio: z.boolean(), aSitioPropio: z.boolean().nullish(), nombra: z.boolean() }),
              ),
            }),
          ),
        })
        .nullish(),
    })
    .nullish(),

  warnings: z.array(z.string()).nullish(),
});

export const resultsInterno = diagnosticResults.extend({ facts: facts.nullish() });

export type ResultsInterno = z.infer<typeof resultsInterno>;
export type FactsInterno = z.infer<typeof facts>;

export function parseResultsInterno(raw: unknown): ResultsInterno | null {
  const validado = resultsInterno.safeParse(raw);
  return validado.success ? validado.data : null;
}

/** Cuando el análisis falla, `runAnalysis` guarda el motivo en el mismo jsonb
 *  (no hay columna de error). Esto lo lee: es información interna y en la
 *  consola sí se muestra tal cual. */
export const resultsFallido = z.object({
  error: z.string(),
  fallo_en: z.string().nullish(),
});

export type ResultsFallido = z.infer<typeof resultsFallido>;

export function parseFallo(raw: unknown): ResultsFallido | null {
  const validado = resultsFallido.safeParse(raw);
  return validado.success ? validado.data : null;
}
