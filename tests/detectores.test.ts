import { describe, expect, it } from "vitest";

import { normalizarDominio } from "@/lib/analysis/collectors/checkDmarc";
import { detectContacto } from "@/lib/analysis/collectors/detectContacto";
import { detectTech } from "@/lib/analysis/collectors/detectTech";
import { detectTracking } from "@/lib/analysis/collectors/detectTracking";
import { analizarContenedor } from "@/lib/analysis/collectors/inspectGtm";
import { parseSeo } from "@/lib/analysis/collectors/parseSeo";

/** Los detectores reciben el HTML de cualquier sitio. Con HTML vacío, roto o
 *  absurdo tienen que devolver hechos, no tirar: un sitio mal armado es un
 *  hallazgo, no un diagnóstico fallido. */

const raros: [string, string][] = [
  ["vacío", ""],
  ["solo espacios", "   \n\t "],
  ["texto plano", "hola, esto no es html"],
  ["sin cerrar", "<html><head><title>x<body><a href="],
  ["binario", "\u0000\u0001�\uD800 <\u0000title>"],
  ["atributos enormes", `<a href="${"x".repeat(200_000)}">a</a>`],
  ["anidado profundo", "<div>".repeat(5_000) + "</div>".repeat(5_000)],
  ["links rotos", '<a href="javascript:void(0)">x</a><a href="http://[::1">y</a><a href="tel:">z</a><a href="mailto:">m</a><a href="https://wa.me/">w</a>'],
  ["scripts raros", "<script>gtag('config', 'G-');</script><script src='//www.googletagmanager.com/gtm.js?id='></script>"],
  ["dos title y meta sin content", "<title></title><title>B</title><meta name=description><link rel=canonical>"],
  ["formularios sin campos", "<form></form><form><input></form><input type=email>"],
];

describe.each(raros)("HTML %s", (_nombre, html) => {
  it("parseSeo no tira", () => {
    expect(() => parseSeo(html, "https://acme.com/")).not.toThrow();
  });
  it("detectTracking no tira", () => {
    expect(() => detectTracking(html)).not.toThrow();
  });
  it("detectTech no tira", () => {
    expect(() => detectTech(html)).not.toThrow();
  });
  it("detectContacto no tira y no inventa vías", () => {
    const c = detectContacto(html);
    expect(c.viasTotal).toBeGreaterThanOrEqual(0);
    expect(c.viasTotal).toBeLessThanOrEqual(4);
  });
});

describe("hechos con HTML vacío", () => {
  it("sin HTML no hay tracking ni vías detectadas", () => {
    expect(detectTracking("").algunTagPresente).toBe(false);
    expect(detectContacto("").viasTotal).toBe(0);
  });

  it("parseSeo con baseUrl rara no tira", () => {
    expect(() => parseSeo('<a href="/x">x</a>', "no-es-url")).not.toThrow();
  });
});

describe("contenedor de GTM", () => {
  it.each(["", "no es js", "{".repeat(1000), "\u0000"])("JS raro no tira", (js) => {
    expect(() => analizarContenedor("GTM-XXXX", js)).not.toThrow();
  });
});

describe("normalizarDominio", () => {
  it.each([
    ["https://www.acme.com.ar/x", "acme.com.ar"],
    ["", null],
    ["no es url", null],
  ])("%s → %s", (entrada, esperado) => {
    const r = normalizarDominio(entrada);
    if (esperado === null) expect(r).toBeNull();
    else expect(r).toBe(esperado);
  });
});
