import { describe, expect, it } from "vitest";

import { aplicarRubrica, puntuarOrganico } from "@/lib/analysis/rubrica";
import { comoSeEscribe } from "@/lib/diagnostico/nombre";

describe("el nombre como lo escribe la empresa", () => {
  it.each([
    ["Abv", ["ABV. Desarrollos hechos por Arquitectos.", "Proyectos - ABV"], "ABV"],
    ["grupo upgrade", ["Grupo Upgrade | Obras"], "Grupo Upgrade"],
    ["Metalurgica Sur", ["Metalúrgica Sur"], "Metalúrgica Sur"],
    // Un título gritado o en minúsculas no es la marca.
    ["Audifarm", ["AUDIFARM - INICIO", "audifarm"], "Audifarm"],
    // Parte de otra palabra, o palabras sueltas: no es el nombre.
    ["Abv", ["ABVentura"], "Abv"],
    ["Sur Campo", ["Todo el SUR, CAMPO y más"], "Sur Campo"],
    ["Abv", [null, undefined], "Abv"],
  ])("%s con %j → %s", (nombre, textos, esperado) => {
    expect(comoSeEscribe(nombre, textos)).toBe(esperado);
  });
});

describe("Google orgánico puntúa solo la categoría", () => {
  const b = (aparece: string, de_marca = false, grupo = "b", keyword = "k") => ({ aparece, de_marca, grupo, keyword, ocupan: [], fuentes: [] });
  const nota = (lista: object[], modelo: number | null = 3) => puntuarOrganico(lista as never, modelo);

  it("aparecer por el nombre propio no suma", () => {
    expect(nota([b("si", true), b("si", true), b("no"), b("no")])).toBe(1);
    expect(nota([b("si", true)])).toBeNull();
    expect(nota([b("no_concluyente")])).toBeNull();
  });

  it("los cortes", () => {
    expect(nota([b("si"), b("no"), b("no"), b("no")])).toBe(2);
    expect(nota([b("si"), b("no"), b("no")])).toBe(3);
    expect(nota([b("si"), b("si"), b("no")])).toBe(4);
    expect(nota([b("si", false, "a"), b("si", false, "a"), b("no")])).toBe(3);
    expect(nota([b("si"), b("si")], 5)).toBe(5);
    expect(nota([b("si"), b("si")], 4)).toBe(4);
  });

  it("reconoce las obras propias aunque el modelo no las marque", () => {
    const canal = { madurez: 2, estado: "parcial" };
    const r = aplicarRubrica(
      {
        canales: { sitio: canal, busqueda: canal },
        mensaje_home: {},
        seo: { rankings: [b("si", false, "a", "Decó Polo departamentos venta"), b("no", false, "b", "departamentos en Palermo")] },
        score_canales: { google_organico: { madurez: 3, detalle: "" } },
      } as never,
      { fetch: { ok: false }, mercado: { nombre: "ABV", marca: { busquedas: [{ termino: "Decó Polo" }] } } } as never,
    );
    expect(r.seo?.rankings.map((x) => x.de_marca)).toEqual([true, false]);
    expect(r.score_canales.google_organico.madurez).toBe(1);
  });
});
