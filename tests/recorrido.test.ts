import { beforeEach, describe, expect, it, vi } from "vitest";

/** El recorrido del sitio y la regla de medición repartida. La web es un mapa
 *  de URL → HTML: lo que no está responde 404. */

const web = vi.hoisted(() => ({ paginas: {} as Record<string, string>, pedidas: [] as string[] }));

vi.mock("@/lib/analysis/collectors/fetchSite", () => ({
  fetchSite: vi.fn(async (url: string, opciones: { soloPublico?: boolean }) => {
    web.pedidas.push(url);
    if (!opciones?.soloPublico) throw new Error("el recorrido tiene que ir en modo soloPublico");
    const html = web.paginas[url.replace(/\/$/, "")];
    const base = { finalUrl: url, redirected: false, contentType: null, elapsedMs: 1 };
    return html === undefined
      ? { ...base, ok: false, status: 404, html: null, error: "El sitio respondió 404" }
      : { ...base, ok: true, status: 200, html, error: null };
  }),
}));

const { analizarRobots, crawlSite } = await import("@/lib/analysis/collectors/crawlSite");
const { analizarDestinos } = await import("@/lib/analysis/collectors/inspectGtm");
const { ajustarMedicion, estaFragmentada } = await import("@/lib/analysis/fragmentacion");
const { extraerHechos } = await import("@/lib/diagnostico/hechos");

const ga = (id: string) => `<script src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>`;
const pixel = (id: string) => `<script>fbq('init', '${id}')</script>`;
const wa = (n: string) => `<a href="https://wa.me/${n}">WhatsApp</a>`;
const link = (url: string) => `<a href="${url}">ver</a>`;

/** Los archivos públicos de Google: id → destinos de esa etiqueta. */
let etiquetas: Record<string, string[]>;

beforeEach(() => {
  web.paginas = {};
  web.pedidas = [];
  etiquetas = {};
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const id = new URL(url).searchParams.get("id") ?? "";
      const destinos = etiquetas[id] ?? [id];
      return new Response(destinos.map((d) => `"vtp_instanceDestinationId":"${d}"`).join(","));
    }),
  );
});

const dominio = (r: Awaited<ReturnType<typeof crawlSite>>, nombre: string) =>
  r!.dominios.find((d) => d.dominio === nombre)!;

describe("crawlSite", () => {
  it("lee páginas internas, cuenta patrones y marca los links rotos", async () => {
    web.paginas = {
      "https://acme.com": `<title>Acme</title><h1>Acme</h1>${link("/a")}${link("/b")}${link("/no")}${link("/x.pdf")}${link("http://2914701368")}`,
      "https://acme.com/a": `<title>Ficha</title>`,
      "https://acme.com/b": `<title>Ficha</title><meta name="description" content="algo">`,
    };
    const r = (await crawlSite("https://acme.com"))!;
    expect(r.paginasLeidas).toBe(3);
    expect(r.patrones).toEqual({ sinH1: 2, sinDescripcion: 2, titulosRepetidos: [{ titulo: "Ficha", veces: 2 }] });
    expect(r.enlacesRotos.map((e) => e.url).sort()).toEqual(["http://2914701368", "https://acme.com/no"]);
    expect(web.pedidas).not.toContain("https://acme.com/x.pdf");
  });

  it("respeta robots.txt y el tope de páginas, y avisa que cortó", async () => {
    web.paginas = {
      "https://acme.com": link("/privado/1") + Array.from({ length: 50 }, (_, i) => link(`/p${i}`)).join(""),
      "https://acme.com/robots.txt": "User-agent: *\nDisallow: /privado/",
      ...Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`https://acme.com/p${i}`, "<title>p</title>"])),
    };
    const r = (await crawlSite("https://acme.com"))!;
    expect(r.paginasLeidas).toBe(30);
    expect(r.cortado).toBe(true);
    expect(web.pedidas).not.toContain("https://acme.com/privado/1");
  });

  it("home ilegible → null, no un recorrido vacío", async () => {
    expect(await crawlSite("https://acme.com")).toBeNull();
  });

  it("dice quién recibe la consulta en cada versión de los otros sitios", async () => {
    const PROPIO = "5491100000001";
    const VENDEDOR = "5491100000002";
    web.paginas = {
      "https://acme.com": `<title>Acme</title>${wa(PROPIO)}${ga("G-ACME00001")}${link("https://torre.com/acme")}${link("https://lago.com/")}`,
      "https://torre.com/acme": `${wa("541100000001")}${ga("G-ACME00001")}`,
      "https://torre.com": `${wa(VENDEDOR)}${ga("G-ACME00001")}${link("https://vendedor.com/")}${link("https://estudio.com/")}`,
      "https://lago.com": `${wa(VENDEDOR)}${wa("5491100000003")}${ga("G-ACME00001")}${link("https://vendedor.com/")}`,
      "https://lago.com/acme": `${wa(PROPIO)}${ga("G-ACME00001")}`,
      "https://vendedor.com": wa(VENDEDOR),
      "https://estudio.com": wa("5491100000009"),
    };
    const r = (await crawlSite("https://acme.com"))!;
    const ver = Object.fromEntries(r.consultas.map((c) => [c.url.replace(/^https:\/\/|\/$/g, ""), c]));
    expect(ver["torre.com/acme"]).toMatchObject({ empresa: true, tercero: null, enlazada: true });
    expect(ver["torre.com"]).toMatchObject({ empresa: false, tercero: "vendedor.com", enlazada: false });
    expect(ver["lago.com"]).toMatchObject({ tercero: "vendedor.com", sinIdentificar: 1, enlazada: true });
    expect(ver["lago.com/acme"]).toMatchObject({ empresa: true, tercero: null });

    // Al informe va de quién es, nunca el número.
    const filas = extraerHechos({ facts: { recorrido: r } })!.consultas!;
    expect(filas).toHaveLength(4);
    expect(JSON.stringify(filas)).not.toMatch(/54\d{6}/);
  });

  it("un número que la empresa publica como teléfono también es suyo", async () => {
    web.paginas = {
      "https://acme.com": `${wa("5491100000001")}<a href="tel:+54 9 11 0000-0004">Ventas</a>${ga("G-ACME00001")}${link("https://torre.com/")}`,
      "https://torre.com": `${wa("541100000004")}${ga("G-ACME00001")}`,
    };
    expect((await crawlSite("https://acme.com"))!.consultas).toMatchObject([{ empresa: true, tercero: null, sinIdentificar: 0 }]);
  });

  it("sin prueba de que el número sea de otro, no lo dice ni dibuja la lámina", async () => {
    web.paginas = {
      "https://acme.com": `${wa("5491100000001")}${ga("G-ACME00001")}${link("https://torre.com/")}`,
      "https://torre.com": `${wa("5491100000002")}${ga("G-ACME00001")}${link("https://estudio.com/")}`,
      "https://estudio.com": "<title>Estudio</title>",
    };
    const r = (await crawlSite("https://acme.com"))!;
    expect(r.consultas).toMatchObject([{ tercero: null, sinIdentificar: 1 }]);
    expect(extraerHechos({ facts: { recorrido: r } })!.consultas).toBeNull();
    // Nadie usa la versión /acme: no se prueba a ciegas.
    expect(web.pedidas).not.toContain("https://torre.com/acme");
  });

  it("varios sitios sin cuenta común → medición repartida", async () => {
    web.paginas = {
      "https://acme.com": `${ga("G-AAAAAAAA11")}${pixel("111111111")}${wa("5492914000000")}${link("https://uno.com")}`,
      "https://uno.com": `${ga("G-BBBBBBBB22")}${pixel("222222222")}${wa("542914000000")}${wa("5492915555555")}`,
    };
    const r = await crawlSite("https://acme.com");
    // El mismo número con y sin el 9 alcanza como prueba, y cuenta una vez.
    expect(dominio(r, "uno.com")).toMatchObject({ relacion: "mismo_sistema" });
    expect(r!.medicion).toEqual({
      sitiosComparados: 2,
      ga4Separadas: true,
      pixelesSeparados: true,
      ga4Distintas: 2,
      pixelesDistintos: 2,
      whatsappDistintos: 2,
    });
  });

  it("una etiqueta de Google que alimenta las dos cuentas NO es medición repartida", async () => {
    etiquetas = { "G-AAAAAAAA11": ["G-AAAAAAAA11", "G-BBBBBBBB22"] };
    web.paginas = {
      "https://acme.com": ga("G-AAAAAAAA11") + link("https://uno.com"),
      "https://uno.com": ga("G-BBBBBBBB22"),
    };
    const r = await crawlSite("https://acme.com");
    expect(dominio(r, "uno.com").relacion).toBe("mismo_sistema");
    expect(r!.medicion.ga4Separadas).toBe(false);
  });

  it("un AW- usado solo en send_to no hereda las cuentas de esa etiqueta", async () => {
    etiquetas = { "G-AAAAAAAA11": ["G-AAAAAAAA11", "AW-123456789"], "AW-123456789": ["G-AAAAAAAA11"] };
    web.paginas = {
      "https://acme.com": ga("G-AAAAAAAA11") + link("https://uno.com"),
      "https://uno.com": `${ga("G-BBBBBBBB22")}<script>gtag('event','conversion',{'send_to':'AW-123456789/x'})</script>`,
    };
    const r = await crawlSite("https://acme.com");
    expect(dominio(r, "uno.com")).toMatchObject({ relacion: "mismo_sistema", ga4: ["G-BBBBBBBB22"] });
    expect(r!.medicion.ga4Separadas).toBe(true);
  });

  it("el sitio de un tercero no cuenta, y sus cuentas no se guardan", async () => {
    web.paginas = {
      "https://acme.com": ga("G-AAAAAAAA11") + link("https://agencia.com"),
      "https://agencia.com": ga("G-BBBBBBBB22") + wa("5491100000000"),
    };
    const r = await crawlSite("https://acme.com");
    expect(dominio(r, "agencia.com")).toMatchObject({ relacion: "solo_enlazado", ga4: [], whatsapp: [] });
    expect(estaFragmentada(r!.medicion)).toBe(false);
  });

  it("varias cuentas en un solo sitio no es medición repartida", async () => {
    web.paginas = { "https://acme.com": ga("G-AAAAAAAA11") + ga("G-BBBBBBBB22") };
    expect(estaFragmentada((await crawlSite("https://acme.com"))!.medicion)).toBe(false);
  });
});

describe("analizarRobots", () => {
  it("usa las reglas de * y gana la más específica", () => {
    const r = analizarRobots(
      "User-agent: otro\nDisallow: /\n\nUser-agent: *\nDisallow: /wp/\nAllow: /wp/ok\nDisallow: /*?*\nSitemap: https://a.com/s.xml",
    );
    expect(r.permite("/hola")).toBe(true);
    expect(r.permite("/wp/x")).toBe(false);
    expect(r.permite("/wp/ok/1")).toBe(true);
    expect(r.permite("/lista?p=2")).toBe(false);
    expect(r.sitemaps).toEqual(["https://a.com/s.xml"]);
  });

  it("sin robots.txt todo está permitido", () => {
    expect(analizarRobots("").permite("/x")).toBe(true);
  });
});

it("analizarDestinos no repite", () => {
  const js = '"vtp_instanceDestinationId":"G-AAAAAAAA11"';
  expect(analizarDestinos(`${js},${js}`)).toEqual(["G-AAAAAAAA11"]);
});

describe("ajustarMedicion", () => {
  const repartida = {
    sitiosComparados: 4,
    ga4Separadas: true,
    pixelesSeparados: true,
    ga4Distintas: 6,
    pixelesDistintos: 4,
    whatsappDistintos: 5,
  };
  const salida = (madurez: number) =>
    ({
      canales: { medicion: { madurez, estado: "activo", insight: "Todo en su lugar", checks: [] } },
      score_canales: { medicion: { detalle: "original" } },
      medicion_deck: { titulo: "original", conclusion: "original" },
    }) as never;

  it("baja un 4 a 2 y reescribe los textos que lo contradecían", () => {
    const r = ajustarMedicion(salida(4), repartida);
    expect(r.canales.medicion).toMatchObject({ madurez: 2, estado: "parcial" });
    expect(r.canales.medicion.insight).toContain("6 cuentas de Analytics y 4 píxeles de Meta en 4 sitios");
    expect(r.score_canales.medicion.detalle.length).toBeLessThanOrEqual(115);
    expect(r.medicion_deck?.titulo).not.toBe("original");
  });

  it("si solo los píxeles están separados, no habla de cuentas de Analytics", () => {
    const r = ajustarMedicion(salida(4), { ...repartida, ga4Separadas: false });
    expect(JSON.stringify(r)).not.toMatch(/Analytics|ninguna cuenta/);
    expect(r.medicion_deck?.conclusion).toContain("ningún píxel es común");
  });

  it("si el modelo ya puntuó 2, respeta sus textos", () => {
    const original = salida(2);
    expect(ajustarMedicion(original, repartida)).toBe(original);
  });

  it("sin recorrido (informe viejo) o sin repartir, no toca nada", () => {
    const original = salida(5);
    expect(ajustarMedicion(original, null)).toBe(original);
    expect(ajustarMedicion(original, { ...repartida, ga4Separadas: false, pixelesSeparados: false })).toBe(original);
  });
});

describe("extraerHechos con recorrido", () => {
  it("al informe van cantidades, nunca ids ni números", async () => {
    web.paginas = {
      "https://acme.com": `${ga("G-AAAAAAAA11")}${wa("5492914000000")}${link("https://uno.com")}`,
      "https://uno.com": `${ga("G-BBBBBBBB22")}${wa("5492914000000")}`,
    };
    const hechos = extraerHechos({ facts: { recorrido: await crawlSite("https://acme.com") } });
    expect(hechos?.sitios?.filas).toHaveLength(2);
    expect(JSON.stringify(hechos)).not.toMatch(/G-AAAA|5492914/);
  });

  it("un informe anterior, sin recorrido, no dibuja la lámina", () => {
    expect(extraerHechos({ facts: { domain: "acme.com" } })?.sitios).toBeNull();
  });
});
