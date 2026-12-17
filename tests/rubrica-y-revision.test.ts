import { beforeEach, describe, expect, it, vi } from "vitest";

const dns = vi.hoisted(() => ({ resolveTxt: vi.fn() }));
vi.mock("node:dns/promises", async (original) => ({ ...(await original<object>()), ...dns }));
vi.mock("@/lib/analysis/lecturas", async (original) => ({
  ...(await original<object>()),
  leerPagina: vi.fn(async (url: string) => ({ url, dominio: new URL(url).hostname, ok: true })),
}));

const { aplicarRubrica, diceQueVende, puntuarBusqueda, puntuarSitio } = await import("@/lib/analysis/rubrica");
const { completarLecturas, fusionar, pedidoDeRevision } = await import("@/lib/analysis/revision");
const { checkDmarc } = await import("@/lib/analysis/collectors/checkDmarc");

const nada = { title: null, descripcion: null, h1: null };
const pagina = (completa: boolean) => ({ descripcion: completa ? "algo" : null, h1Total: completa ? 1 : 0 });
const hechos = (cambios: object = {}, internas: object[] = []) =>
  ({
    fetch: { ok: true, elapsedMs: 900 },
    seo: {
      title: "Muebles a medida en Bahía Blanca",
      metaDescription: "x".repeat(100),
      h1Count: 1,
      h1Texts: ["Soluciones"],
      canonical: "https://a.com/",
      htmlLang: "es",
    },
    tech: { libraries: [] },
    pageSpeed: { performance: 90, crux: null },
    recorrido: { dominios: [{ relacion: "principal", paginas: [pagina(true), ...internas] }] },
    ...cambios,
  }) as never;

describe("diceQueVende", () => {
  it("exige palabras textuales y concretas", () => {
    const titulo = "Muebles a medida en Bahía Blanca";
    expect(diceQueVende("muebles a medida", titulo)).toBe(true);
    expect(diceQueVende("cocinas", titulo)).toBe(false);
    expect(diceQueVende("mueble", titulo)).toBe(false);
    expect(diceQueVende("Desarrollos", "ABV. Desarrollos hechos por Arquitectos.")).toBe(false);
    expect(diceQueVende("desarrollos inmobiliarios", "Desarrollos inmobiliarios")).toBe(true);
    expect(diceQueVende(null, titulo)).toBe(false);
  });
});

describe("notas por código", () => {
  it("la lectura del modelo mueve un punto, no tres", () => {
    const si = { ...nada, title: "muebles a medida" };
    expect([puntuarSitio(hechos(), nada), puntuarSitio(hechos(), si)]).toEqual([4, 5]);
    expect([puntuarBusqueda(hechos(), nada), puntuarBusqueda(hechos(), si)]).toEqual([3, 4]);
  });

  it("las páginas internas sin descripción ni encabezado no dejan llegar al 5", () => {
    const si = { ...nada, title: "muebles a medida" };
    const bien = [true, true, true].map(pagina);
    expect(puntuarBusqueda(hechos({}, bien), si)).toBe(5);
    expect(puntuarBusqueda(hechos({}, [...bien, pagina(false), pagina(false)]), si)).toBe(4);
  });

  it("sin PageSpeed no baja, pero no llega a 5", () => {
    expect(puntuarSitio(hechos({ pageSpeed: { performance: null, crux: null } }), { ...nada, title: "muebles" })).toBe(4);
  });

  it("si la home no se pudo leer, no toca lo que puso el modelo", () => {
    const canales = { sitio: { madurez: 2, estado: "a_validar" }, busqueda: { madurez: 2, estado: "a_validar" } };
    const salida = { canales, mensaje_home: nada } as never;
    expect(aplicarRubrica(salida, hechos({ fetch: { ok: false } })).canales).toEqual(canales);
  });
});

describe("revisión de lo investigado", () => {
  const competidor = (nombre: string, sitio: string | null, instagram: string | null = null) => ({ nombre, sitio, instagram });
  const informe = (...mapa_sector: object[]) => ({ mapa_sector }) as never;
  const lectura = (dominio: string) => ({ dominio }) as never;
  const busqueda = (query: string) => ({ query, resultados: [] });

  it("pide la home sin leer, el sitio que falta y el Instagram sin buscar", () => {
    const pedido = pedidoDeRevision(
      informe(competidor("AT Developers", "https://www.at.com"), competidor("Portland", null, "9K")),
      [],
      [],
      10,
    );
    expect(pedido).toMatch(/home de: AT Developers/);
    expect(pedido).toMatch(/sitio propio de: Portland/);
    expect(pedido).toMatch(/Instagram .* de: AT Developers\./);
  });

  it("con todo mirado no pide nada, aunque el dato no haya aparecido", () => {
    const datos = informe(competidor("AT Developers", "https://www.at.com"));
    expect(pedidoDeRevision(datos, [lectura("at.com")], [busqueda("atdevelopers instagram")], 10)).toBeNull();
  });

  it("pide reemplazar a un competidor sin anuncios ni medición, salvo que lo declare la empresa", () => {
    const leida = (estado: string, ga4: boolean) =>
      ({
        dominio: "pride.com",
        mercado: { googleAds: { estado: "sin_resultados" }, metaAds: { estado } },
        tracking: { ga4, gtm: false, metaPixel: false, googleAdsConversion: false },
      }) as never;
    const pedir = (origen: string, l: never) =>
      pedidoDeRevision(informe({ ...competidor("Pride", "https://pride.com", "1K"), origen }), [l], [], 10);
    expect(pedir("detectado", leida("sin_resultados", false))).toMatch(/Pride no vimos anuncios ni medición/);
    expect(pedir("declarado", leida("sin_resultados", false))).toBeNull();
    expect(pedir("detectado", leida("sin_resultados", true))).toBeNull();
    // No haber podido consultar no es falta de actividad.
    expect(pedir("detectado", leida("no_consultado", false))).toBeNull();
  });

  it("sin búsquedas disponibles solo pide lecturas", () => {
    expect(pedidoDeRevision(informe(competidor("Portland", null)), [], [], 0)).toBeNull();
  });

  it("fusiona solo lo que cambió y descarta null", () => {
    const base = { tesis: 1, sector: 2, captacion: 3 } as never;
    expect(fusionar(base, { sector: 9, captacion: null })).toEqual({ tesis: 1, sector: 9, captacion: 3 });
    expect(fusionar(base, "texto")).toBe(base);
  });

  it("el código lee las homes que faltan, sin repetir", async () => {
    const datos = informe(competidor("A", "https://a.com"), competidor("B", "https://b.com"), competidor("C", null));
    const lecturas = await completarLecturas(datos, [lectura("a.com")], "cliente.com");
    expect(lecturas.map((l) => l.dominio)).toEqual(["a.com", "b.com"]);
  });
});

describe("checkDmarc cuando falla el DNS local", () => {
  const responder = (datos: object) => vi.stubGlobal("fetch", vi.fn(async () => Response.json(datos)));
  beforeEach(() => {
    dns.resolveTxt.mockRejectedValue(Object.assign(new Error(), { code: "ECONNREFUSED" }));
  });

  it("lee el registro por HTTPS", async () => {
    responder({ Status: 0, Answer: [{ type: 5, data: "x." }, { type: 16, data: '"v=DMARC1; " "p=reject"' }] });
    expect(await checkDmarc("a.com")).toMatchObject({ exists: true, policy: "reject", error: null });
  });

  it("NXDOMAIN es ausencia verificada; una falla del servicio, no", async () => {
    responder({ Status: 3 });
    expect((await checkDmarc("a.com")).exists).toBe(false);
    responder({ Status: 2 });
    expect((await checkDmarc("a.com")).exists).toBeNull();
  });
});
