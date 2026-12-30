import { describe, expect, it } from "vitest";

import { aPuntaje, computeScores } from "@/lib/analysis/score";
import { motivoReintento, MINUTOS_COLGADO } from "@/lib/consola/reintento";
import { esInformeVisible, nivelDeScore, parseResults } from "@/lib/diagnostico/results";
import {
  armarPayload,
  esEmailValido,
  esUrlValida,
  errorDeSitio,
  esRedValida,
  esWhatsappValido,
  primerError,
  sanitizarCompetidores,
  validarFormulario,
  validarPaso,
  type CamposFormulario,
} from "@/lib/diagnostico/validacion";

const vacio: CamposFormulario = {
  name: "",
  website: "",
  red: "",
  vende: "",
  zona: "",
  provincia: "",
  facturacion: "",
  equipo: "",
  cierre: "",
  inversion: "",
  rol: "",
  contact_name: "",
  contact_email: "",
  whatsapp: "",
};
const lleno: CamposFormulario = {
  ...vacio,
  name: "Acme",
  website: "acme.com",
  red: "@acme",
  vende: "Servicio",
  zona: "CABA",
  facturacion: "Prefiero no decirlo",
  equipo: "3 a 5",
  cierre: "Meses",
  inversion: "Nada",
  rol: "Marketing",
  contact_name: "Uli",
  contact_email: "uli@acme.com",
};

describe("formulario del cliente", () => {
  it("vacío: un error por campo obligatorio", () => {
    expect(Object.keys(validarFormulario(vacio))).toHaveLength(12);
  });

  it("lleno: sin errores", () => {
    expect(validarFormulario(lleno)).toEqual({});
  });

  it("solo espacios cuenta como vacío", () => {
    expect(validarFormulario({ ...lleno, name: "   " }).name).toBe("Falta el nombre de la empresa");
  });

  it.each(["https://acme", "https://.acme.com", "https://acme.com.", "ftp://acme.com", "http://"])(
    "sitio inválido: %s",
    (sitio) => {
      expect(esUrlValida(sitio)).toBe(false);
    },
  );

  it.each(["uli", "uli@", "@acme.com", "uli@acme", "u li@acme.com"])("email inválido: %s", (email) => {
    expect(esEmailValido(email)).toBe(false);
  });

  it("el error del paso 2 no bloquea el paso 1, y el submit vuelve al primer paso con error", () => {
    const campos = { ...lleno, contact_email: "mal", website: "" };
    expect(Object.keys(validarPaso(1, campos))).toEqual(["website"]);
    expect(Object.keys(validarPaso(2, campos))).toEqual(["contact_email"]);
    expect(primerError(validarFormulario(campos))).toEqual({ paso: 1, campo: "website" });
    expect(primerError({})).toBeNull();
  });

  it("el payload sale con el esquema del endpoint", () => {
    const p = armarPayload({ ...lleno, contact_email: " ULI@Acme.com " }, ["", "b.com", "B.com"]);
    expect(p.website).toBe("https://acme.com");
    expect(p.contact_email).toBe("uli@acme.com");
    expect(p).not.toHaveProperty("provincia");
    expect(armarPayload({ ...lleno, red: "acme" }).red).toBe("@acme");
    expect(p.competidores).toEqual(["https://b.com"]);
    expect(armarPayload(lleno)).not.toHaveProperty("competidores");
  });

  it("la provincia se pide solo si venden en otra provincia", () => {
    const otra = { ...lleno, zona: "Otra provincia" };
    expect(validarFormulario(otra).provincia).toBe("Elegí la provincia");
    expect(validarFormulario({ ...otra, provincia: "Córdoba" })).toEqual({});
  });

  it.each(["instagram.com/acme", "https://www.facebook.com/acme", "linktr.ee/acme", "http://10.0.0.1", "https://a:b@acme.com"])(
    "no sirve como sitio: %s",
    (sitio) => expect(errorDeSitio(sitio)).not.toBeNull(),
  );

  it("la red y el WhatsApp aceptan lo que la gente escribe", () => {
    for (const red of ["", "@acme", "acme.sa", "instagram.com/acme"]) expect(esRedValida(red)).toBe(true);
    for (const red of ["hola que tal", "@", "javascript:alert(1)", "https://x.com/acme"]) expect(esRedValida(red)).toBe(false);
    for (const wa of ["", "+54 9 291 412-3456", "(011) 4123-4567"]) expect(esWhatsappValido(wa)).toBe(true);
    for (const wa of ["123", "llamame", "1".repeat(16)]) expect(esWhatsappValido(wa)).toBe(false);
  });

  it("sanitizarCompetidores tolera basura y recorta a 3", () => {
    expect(sanitizarCompetidores(null)).toEqual([]);
    expect(sanitizarCompetidores("a.com" as never)).toEqual([]);
    expect(sanitizarCompetidores([1, null, {}, "  "] as never)).toEqual([]);
    expect(sanitizarCompetidores(["a.com", "b.com", "c.com", "d.com"])).toHaveLength(3);
    // Un nombre (no un dominio) se guarda tal cual, sin inventar URL.
    expect(sanitizarCompetidores(["La Anónima"])).toEqual(["La Anónima"]);
  });
});

describe("puntaje", () => {
  const canal = (madurez: number) => ({ madurez }) as never;
  const canales = (m: Partial<Record<"sitio" | "contacto" | "orden" | "busqueda" | "medicion", number>>) =>
    ({
      sitio: canal(m.sitio ?? 5),
      contacto: canal(m.contacto ?? 5),
      orden: canal(m.orden ?? 5),
      busqueda: canal(m.busqueda ?? 5),
      medicion: canal(m.medicion ?? 5),
    }) as never;

  it("los extremos de la escala", () => {
    expect(aPuntaje(1)).toBe(30);
    expect(aPuntaje(5)).toBe(100);
  });

  it("un canal del sitio en 1 pone techo de 64 aunque el resto sea perfecto", () => {
    const s = computeScores({ canales: canales({ contacto: 1 }), score_canales: undefined } as never);
    expect(s.score_general).toBeLessThanOrEqual(64);
    expect(s.nivel).toBe("en_desarrollo");
  });

  it("sin score_canales (informe viejo) no tira", () => {
    expect(() => computeScores({ canales: canales({}) } as never)).not.toThrow();
  });

  it("externos todos en null: no divide por cero", () => {
    const nulo = { madurez: null, detalle: "" };
    const externos = {
      google_organico: nulo,
      redes_ficha: nulo,
      google_ads: nulo,
      meta_ads: nulo,
      sitio: { detalle: "" },
      medicion: { detalle: "" },
      conclusion: "",
    };
    const s = computeScores({ canales: canales({}), score_canales: externos } as never);
    expect(Number.isFinite(s.score_general)).toBe(true);
  });

  it("niveles: 39 inicial, 40 en desarrollo, 65 sólido", () => {
    expect(nivelDeScore(39).id).toBe("inicial");
    expect(nivelDeScore(40).id).toBe("en_desarrollo");
    expect(nivelDeScore(64).id).toBe("en_desarrollo");
    expect(nivelDeScore(65).id).toBe("solido");
  });
});

describe("informe guardado", () => {
  it.each([null, undefined, "texto", 42, [], {}, { error: "falló" }])(
    "parseResults(%j) devuelve null en vez de tirar",
    (raw) => {
      expect(parseResults(raw)).toBeNull();
    },
  );

  it("solo preliminary y sent muestran informe", () => {
    expect(["pending", "analyzing", "preliminary", "sent", "failed", ""].filter(esInformeVisible)).toEqual([
      "preliminary",
      "sent",
    ]);
  });
});

describe("reintento desde la consola", () => {
  const ahora = Date.parse("2026-12-15T12:00:00Z");
  const hace = (min: number) => new Date(ahora - min * 60_000).toISOString();

  it("failed se reintenta siempre", () => {
    expect(motivoReintento("failed", null, ahora)).toBe("failed");
  });

  it("pending/analyzing solo pasado el umbral", () => {
    expect(motivoReintento("analyzing", hace(MINUTOS_COLGADO - 1), ahora)).toBeNull();
    expect(motivoReintento("analyzing", hace(MINUTOS_COLGADO), ahora)).toBe("colgado");
  });

  it("sin fecha o con fecha basura no ofrece el botón", () => {
    expect(motivoReintento("pending", null, ahora)).toBeNull();
    expect(motivoReintento("pending", "no-es-fecha", ahora)).toBeNull();
  });

  it("preliminary y sent no se reintentan", () => {
    expect(motivoReintento("preliminary", hace(999), ahora)).toBeNull();
    expect(motivoReintento("sent", hace(999), ahora)).toBeNull();
  });
});
