import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { esDeOtraLamina, repeticiones } = await import("@/lib/analysis/repeticiones");
const { completarActivos } = await import("@/lib/analysis/completar");
const { pedidoDeRevision } = await import("@/lib/analysis/revision");

const hechos = (tercero: string | null = null) => ({ recorrido: { consultas: [{ tercero }] } }) as never;
const informe = (campos: object) => campos as never;

describe("un dato, una lámina", () => {
  it("marca las cifras fuera de su lámina, no en la suya ni en la síntesis", () => {
    const r = repeticiones(
      informe({
        google_ads: { titulo: "Tiene 8 anuncios" },
        redes_ficha: { titulo: "4,7★ con 27 opiniones" },
        sintesis: { tiene: ["8 anuncios y 4,7★"] },
        escena: { conclusion: "Con 8 anuncios encendidos" },
        score_canales: { google_ads: { detalle: "8 anuncios" }, redes_ficha: { detalle: "4,7★" } },
      }),
      hechos(),
    );
    expect(r).toEqual([
      { que: "la cantidad de anuncios", campos: ["escena", "score_canales"] },
      { que: "la nota o las opiniones de la ficha de Google", campos: ["score_canales"] },
    ]);
  });

  it("reconoce al tercero por su dominio, y deja nombrarlo donde corresponde", () => {
    const r = repeticiones(
      informe({
        recorrido: [{ detalle: "Le llega a Ocampo Propiedades" }],
        google_ads: { titulo: "Ocampo Propiedades anuncia sobre la marca" },
        sintesis: { falta: ["Ocampo Propiedades recibe consultas"] },
        conclusiones: { metodo: "Primero ordenar", a_validar: "El acuerdo con Ocampo Propiedades" },
      }),
      hechos("ocampopropiedades.com"),
    );
    expect(r).toEqual([{ que: expect.stringContaining("ocampopropiedades.com"), campos: ["recorrido"] }]);
  });

  it("la revisión lo pide desde tres campos, y se suma si ya había algo pendiente", () => {
    const pedir = (campos: string[], sitio: string | null) =>
      pedidoDeRevision(
        informe({ mapa_sector: sitio ? [{ nombre: "A", sitio, instagram: "1K" }] : [] }),
        [], [], 0, undefined, [{ que: "los seguidores", campos }],
      );
    expect(pedir(["tesis", "home"], null)).toBeNull();
    expect(pedir(["tesis", "home", "plan"], null)).toMatch(/los seguidores: sobra en tesis, home, plan/);
    expect(pedir(["tesis"], "https://a.com")).toMatch(/home de: A[\s\S]*sobra en tesis/);
  });

  it("el punto de partida descarta lo que tiene su lámina", () => {
    const tarjeta = (dato: string, etiqueta: string) => ({ dato, etiqueta });
    expect(esDeOtraLamina(tarjeta("14K", "seguidores en Instagram"))).toBe(false);
    const r = completarActivos(
      [tarjeta("8", "anuncios en Google"), tarjeta("4,7★ · 27", "opiniones"), tarjeta("+35 años", "de trayectoria"), tarjeta("14K", "seguidores")],
      { seo: { urlsInternasTotal: 13 }, contacto: { viasTotal: 3 }, pageSpeed: null } as never,
    );
    expect(r.map((a) => a.dato)).toEqual(["+35 años", "14K", "13 páginas"]);
  });
});
