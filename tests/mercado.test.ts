import { beforeEach, describe, expect, it, vi } from "vitest";

import { avisosDeMercado, consultarMercado, elegirPagina, facebookDe } from "@/lib/analysis/collectors/mercado";
import { completarMercado } from "@/lib/analysis/completarMercado";
import { reservarMercado } from "@/lib/analysis/lecturas";

/** SerpApi y Apify falsos: cada test dice qué contesta cada consulta. */
let serpapi: (p: URLSearchParams) => unknown;
let apify: (entrada: { startUrls: [{ url: string }]; onlyTotal?: boolean }) => unknown;

beforeEach(() => {
  vi.stubEnv("SERPAPI_API_KEY", "clave-secreta");
  vi.stubEnv("APIFY_TOKEN", "token-secreto");
  serpapi = () => ({ error: "Google hasn't returned any results for this search." });
  apify = () => [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, opciones?: RequestInit) => {
      const datos = url.includes("serpapi.com")
        ? serpapi(new URL(url).searchParams)
        : apify(JSON.parse(opciones!.body as string));
      return datos instanceof Response ? datos : Response.json(datos);
    }),
  );
});

const pedido = { nombre: "Acme", dominio: "acme.com", provincia: "Buenos Aires", html: null };
const creativos = (n: number, destino = "acme.com") => ({
  search_information: { total_results: n },
  ad_creatives: [{ advertiser_id: "AR1", advertiser: "Acme SA", target_domain: destino }],
});

describe("consultarMercado", () => {
  it("sin resultados no es cero: queda como no visto", async () => {
    const m = await consultarMercado(pedido);
    expect(m.googleAds).toMatchObject({ estado: "sin_resultados", ultimos30: null });
    expect(m.metaAds).toMatchObject({ estado: "sin_resultados", activos: null });
    expect(m.ficha.estado).toBe("sin_resultados");
    expect(avisosDeMercado(m)).toEqual([]);
  });

  it("la cuenta de la empresa suma lo que va a sus otros sitios; la de una agencia no", async () => {
    let destino = "obra-acme.com";
    serpapi = (p) => {
      if (p.get("engine") !== "google_ads_transparency_center") return {};
      if (p.get("advertiser_id")) return creativos(p.get("start_date") ? 8 : 23, destino);
      return creativos(p.get("start_date") ? 3 : 7);
    };
    const propios = ["acme.com", "obra-acme.com"];
    expect((await consultarMercado({ ...pedido, propios })).googleAds).toMatchObject({ ultimos30: 8, historicos: 23 });
    destino = "otro-cliente.com";
    expect((await consultarMercado({ ...pedido, propios })).googleAds).toMatchObject({ ultimos30: 3, historicos: 7 });
  });

  it("la ficha tiene que enlazar al sitio de la empresa", async () => {
    serpapi = (p) =>
      p.get("engine") === "google_maps"
        ? { local_results: [{ title: "Homónimo", rating: 1, website: "https://otra.com" }, { title: "Acme", rating: 4.7, reviews: 27, website: "http://www.acme.com/" }] }
        : {};
    expect((await consultarMercado(pedido)).ficha).toMatchObject({ estado: "visto", rating: 4.7, resenas: 27 });
  });

  it("en Meta usa el ID de la página de anuncios, no el total del enlace", async () => {
    apify = ({ startUrls: [{ url }], onlyTotal }) => {
      if (url === "https://www.facebook.com/acme") return [{ totalCount: 115, results: [{ pageID: "999", totalCount: 115 }], pageInfo: { page: { name: "Acme" } } }];
      if (!url.includes("view_all_page_id=999")) return [];
      if (onlyTotal) return [{ totalCount: 20 }];
      return ["https://api.whatsapp.com/send", "https://acme.com/x"].map((linkUrl) => ({ snapshot: { linkUrl } }));
    };
    const { metaAds } = await consultarMercado({ ...pedido, html: '<a href="https://www.facebook.com/acme">', propios: ["acme.com"] });
    expect(metaAds).toMatchObject({ activos: 20, pagina: "Acme", muestra: 2 });
    expect(metaAds.destinos).toContainEqual({ destino: "WhatsApp", anuncios: 1 });
  });

  it("sin cupo no tira ni expone la clave, y queda avisado", async () => {
    serpapi = () => new Response("", { status: 429 });
    apify = () => new Response("", { status: 402 });
    const m = await consultarMercado(pedido);
    expect([m.googleAds.motivo, m.metaAds.motivo, m.ficha.motivo]).toEqual(["sin_cupo", "sin_cupo", "sin_cupo"]);
    expect(avisosDeMercado(m)).toHaveLength(3);
    expect(JSON.stringify(m)).not.toMatch(/secret/);
  });
});

describe("a qué página de Facebook creerle", () => {
  it("saca el enlace del sitio y descarta el píxel y los de compartir", () => {
    expect(facebookDe('"https://www.facebook.com/tr?id=1" "https://www.facebook.com/sharer/x" "https://www.facebook.com/profile.php?id=100"')).toBe(
      "https://www.facebook.com/profile.php?id=100",
    );
    expect(facebookDe('"https://www.facebook.com/tr?id=1"')).toBeNull();
  });

  it("una inmobiliaria que publicita la obra de otro no es la empresa", () => {
    const anuncio = (pageID: string, pageName: string, linkUrl: string) => ({ pageID, pageName, snapshot: { linkUrl } });
    const ajena = anuncio("1", "Ocampo Propiedades", "https://depampa.com/x");
    expect(elegirPagina([ajena], "DePampa", "depampa.com")).toBeNull();
    expect(elegirPagina([ajena, anuncio("2", "De Pampa OK", "https://depampa.com/")], "DePampa", "depampa.com")?.id).toBe("2");
    expect(elegirPagina([anuncio("3", "Fans de DePampa", "https://otra.com")], "DePampa", "depampa.com")).toBeNull();
  });
});

it("reserva una consulta por competidor, hasta el tope", () => {
  const registro = { conMercado: [] as string[] };
  expect(reservarMercado(registro, "https://www.a.com/")).toBe(true);
  expect(reservarMercado(registro, "https://a.com/contacto")).toBe(false);
  for (const d of ["b", "c", "d"]) reservarMercado(registro, `https://${d}.com`);
  expect(reservarMercado(registro, "https://e.com")).toBe(false);
});

describe("completarMercado", () => {
  const mercado = (google: number | null, meta: number | null, rating: number | null = null) =>
    ({
      dominio: "rival.com",
      googleAds: { estado: google === null ? "sin_resultados" : "visto", ultimos30: google, fuente: "https://g" },
      metaAds: { estado: meta === null ? "sin_resultados" : "visto", activos: meta, fuente: "https://m", destinos: [{ destino: "WhatsApp", anuncios: 8 }], muestra: 10 },
      ficha: { estado: rating === null ? "sin_resultados" : "visto", rating, resenas: 12, fuente: "https://f", nombre: "Acme", categoria: null },
    }) as never;
  const celdas = { google_ads: "a validar", meta_ads: "a validar", instagram: "9K", ficha: "a validar", sitio: "x" };
  const bloque = { estado: "a_validar", actividad: "desconocida", hallazgo: "", titulo: "t", fuentes: [], comparativa: [{ nombre: "Acme", valor: "99", propio: true }] };
  const salida = {
    mapa_sector: [{ nombre: "Rival", sitio: "https://www.rival.com/", celdas, rating: null, resenas: null }],
    sector: { propio: celdas },
    google_ads: bloque,
    meta_ads: bloque,
    ficha_google: null,
    score_canales: { google_ads: { madurez: 4, detalle: "" }, meta_ads: { madurez: null, detalle: "" } },
  } as never;
  const hechos = (m: unknown, conversion = true) =>
    ({ mercado: m, tracking: { googleAdsConversion: conversion, metaPixel: true }, recorrido: null }) as never;
  const lecturas = [{ mercado: mercado(9, null, 4.6) }] as never;

  it("pisa los números del modelo con los consultados", () => {
    const r = completarMercado(salida, hechos(mercado(8, 20, 4.7)), lecturas, "Acme");
    expect(r.google_ads?.comparativa?.map((b) => b.valor)).toEqual(["8", "9"]);
    expect(r.google_ads).toMatchObject({ estado: "verificado", actividad: "activa", fuentes: ["https://g"] });
    expect(r.meta_ads?.comparativa?.map((b) => b.valor)).toEqual(["20", null]);
    expect(r.meta_ads?.destinos).toEqual(["Acme: 8 de 10 revisados → WhatsApp"]);
    expect(r.mapa_sector?.[0]).toMatchObject({ rating: "4,6", celdas: { google_ads: "9 en 30 días", meta_ads: "no vimos", ficha: "4,6★ · 12", instagram: "9K" } });
    expect(r.ficha_google).toMatchObject({ estado: "verificado", rating: "4,7" });
    expect(r.score_canales.meta_ads.madurez).toBe(3);
  });

  it("sin anuncios vistos no puntúa, y sin conversión no pasa de 2", () => {
    expect(completarMercado(salida, hechos(mercado(null, null)), lecturas, "Acme").score_canales.google_ads.madurez).toBeNull();
    expect(completarMercado(salida, hechos(mercado(8, 20), false), lecturas, "Acme").score_canales.google_ads.madurez).toBe(2);
  });

  it("sin datos de mercado deja el informe como vino", () => {
    expect(completarMercado(salida, hechos(null), [], "Acme")).toBe(salida);
  });
});
