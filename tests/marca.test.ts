import { beforeEach, describe, expect, it, vi } from "vitest";

import { avisosDeMercado, consultarMercado, leerAnunciantes, terminosDeMarca } from "@/lib/analysis/collectors/mercado";
import { extraerHechos } from "@/lib/diagnostico/hechos";

const sitio = (dominio: string, relacion: string, titulo: string | null) => ({
  dominio,
  relacion,
  paginas: [
    { url: `https://${dominio}/interna/`, titulo: "Otra cosa" },
    { url: `https://${dominio}/`, titulo },
  ],
});

describe("terminosDeMarca", () => {
  it("la empresa y sus otros sitios, con el nombre como se escribe", () => {
    expect(
      terminosDeMarca("Abv", [
        sitio("abv.com.ar", "principal", "ABV. Desarrollos hechos por Arquitectos."),
        sitio("decopolo.com.ar", "mismo_sistema", "Decó Polo - Simplemente Único"),
        sitio("benature.com.ar", "mismo_sistema", "Be Nature - Viví la pausa"),
        sitio("socio.com", "solo_enlazado", "Socio"),
      ]),
    ).toEqual(["Abv Desarrollos", "Decó Polo", "Be Nature"]);
  });

  it("si el título no dice la marca usa el dominio, sin repetir y con tope", () => {
    const otros = ["uno", "dosdos", "trestres", "cuatro", "cinco"].map((d) => sitio(`${d}.com`, "mismo_sistema", "Inicio"));
    expect(terminosDeMarca("Muebles Acme", [sitio("mueblesacme.com.ar", "mismo_sistema", null), ...otros])).toEqual([
      "Muebles Acme", "uno", "dosdos", "trestres",
    ]);
  });

  it("sin recorrido, el nombre solo", () => {
    expect(terminosDeMarca("Abv", [])).toEqual(["Abv"]);
  });
});

it("un anunciante por dominio, separando los propios y los que nombran la marca", () => {
  const r = leerAnunciantes(
    [
      // Así llegan de verdad: el enlace es un redirect de Google.
      { source: "Rival", link: "https://www.google.com.ar/goto?x=1", displayed_link: "https://www.rival.com › a", title: "Departamentos" },
      { source: "Rival", link: "https://rival.com/b", title: "Deco Polo a estrenar" },
      { source: "Decó Polo", link: "https://decopolo.com.ar/", title: "Decó Polo" },
      { source: "Inmobiliaria Sur", link: "https://www.google.com.ar/goto?x=2", displayed_link: "https://www.acme.com", title: "Obra" },
      { title: "sin enlace", link: "https://www.google.com.ar/goto?x=3" },
    ],
    "Decó Polo",
    ["acme.com", "decopolo.com.ar"],
  );
  expect(r).toEqual([
    { nombre: "Rival", dominio: "rival.com", propio: false, aSitioPropio: false, nombra: true },
    { nombre: "Decó Polo", dominio: "decopolo.com.ar", propio: true, aSitioPropio: false, nombra: true },
    { nombre: "Inmobiliaria Sur", dominio: "acme.com", propio: false, aSitioPropio: true, nombra: false },
  ]);
});

describe("anuncios sobre la marca", () => {
  let contestar: (q: string) => unknown;
  let consultas: string[];
  beforeEach(() => {
    vi.stubEnv("SERPAPI_API_KEY", "clave-secreta");
    vi.stubEnv("APIFY_TOKEN", "token-secreto");
    consultas = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (!url.includes("serpapi.com")) return Response.json([]);
        const p = new URL(url).searchParams;
        if (p.get("engine") !== "google_ads") return Response.json({});
        consultas.push(p.get("q")!);
        const r = contestar(p.get("q")!);
        return r instanceof Response ? r : Response.json(r);
      }),
    );
  });
  const pedido = { nombre: "Acme", dominio: "acme.com", provincia: null, html: null, propios: ["acme.com"] };
  const hechos = (mercado: unknown) => extraerHechos({ facts: { mercado } });

  it("lo que se vio llega al informe; lo que falló no se cuenta como mirado", async () => {
    contestar = (q) =>
      q === "Acme"
        ? { ads: [{ source: "Rival", link: "https://rival.com", title: "x" }] }
        : q === "Obra"
          ? {}
          : new Response("", { status: 429 });
    const m = await consultarMercado({ ...pedido, marcas: ["Acme", "Obra", "Otra"] });
    expect(m.marca?.estado).toBe("visto");
    expect(hechos(m)?.marca).toEqual([
      { termino: "Acme", ajenos: [{ nombre: "Rival", aSitioPropio: false }], cubre: false },
      { termino: "Obra", ajenos: [], cubre: false },
    ]);
    expect(JSON.stringify(m)).not.toMatch(/secret/);
  });

  it("sin cupo queda avisado y no se dibuja; a un competidor no se le consulta", async () => {
    contestar = () => new Response("", { status: 429 });
    const m = await consultarMercado({ ...pedido, marcas: ["Acme"] });
    expect(m.marca).toMatchObject({ estado: "no_consultado", motivo: "sin_cupo" });
    expect(avisosDeMercado(m).join()).toContain("Anuncios sobre la marca");
    expect(hechos(m)?.marca).toBeNull();

    consultas = [];
    expect((await consultarMercado({ ...pedido, propios: undefined })).marca).toBeNull();
    expect(consultas).toEqual([]);
  });
});
