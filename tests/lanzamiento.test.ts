import { describe, expect, it, vi } from "vitest";

import { bloqueantes, evaluar, MANUALES, type EntradaLanzamiento } from "@/lib/lanzamiento/checklist";

const { cifrar, descifrar } = await import("@/lib/seguridad/cifrado");

const listo: EntradaLanzamiento = {
  produccion: true,
  appUrl: "https://auditoria.qualita.studio",
  baseAviso: "https://auditoria.qualita.studio",
  mp: {
    origen: "consola",
    hayToken: true,
    hayAvisos: true,
    ilegible: false,
    cuenta: { id: 1, nickname: "QUALITA", email: null, site_id: "MLA", prueba: false },
  },
  analisis: { live: true, claveAnthropic: true, modelo: "claude-opus-5-5", topeUsd: 6 },
  proveedores: {
    SerpApi: { unidad: "busquedas", usado: 0, queda: 5000, total: 5000, renueva: null },
    Apify: { unidad: "usd", usado: 0, queda: 49, total: 49, renueva: null },
  },
  serpPorAuditoria: 17,
  pagespeed: true,
  mail: { resend: true, remitente: true },
  inngest: true,
  captcha: true,
  tablas: { pagos: true, secretos: true },
  precio: "$90.000",
  hechos: MANUALES.map((m) => m.id),
};
const item = (e: EntradaLanzamiento, id: string) => evaluar(e).find((i) => i.id === id)!;

describe("la lista de lanzamiento", () => {
  it("con todo listo no falta nada y se puede abrir", () => {
    const items = evaluar(listo);
    expect(items.filter((i) => i.estado !== "ok")).toEqual([]);
    expect(bloqueantes(items)).toEqual([]);
  });

  it("sin cuenta de Mercado Pago, con credencial de prueba o rechazada: no se puede abrir", () => {
    for (const mp of [
      { ...listo.mp, hayToken: false, cuenta: null, origen: null },
      { ...listo.mp, cuenta: { ...(listo.mp.cuenta as object), prueba: true } },
      { ...listo.mp, cuenta: "rechazada" },
      { ...listo.mp, hayAvisos: false },
    ] as EntradaLanzamiento["mp"][]) {
      expect(bloqueantes(evaluar({ ...listo, mp })).length).toBeGreaterThan(0);
    }
  });

  it("los planes gratis de SerpApi y Apify avisan pero no frenan", () => {
    const e: EntradaLanzamiento = {
      ...listo,
      proveedores: {
        SerpApi: { unidad: "busquedas", usado: 50, queda: 200, total: 250, renueva: null },
        Apify: { unidad: "usd", usado: 1, queda: 4, total: 5, renueva: null },
      },
    };
    expect(item(e, "serpapi")).toMatchObject({ estado: "aviso" });
    expect(item(e, "serpapi").detalle).toContain("unas 11 más");
    expect(item(e, "apify")).toMatchObject({ estado: "aviso" });
    expect(bloqueantes(evaluar(e))).toEqual([]);
  });

  it("localhost no es una dirección pública; Inngest solo frena publicado", () => {
    expect(item({ ...listo, appUrl: "http://localhost:3000" }, "app_url")).toMatchObject({ estado: "falta", bloquea: true });
    expect(item({ ...listo, inngest: false }, "inngest")).toMatchObject({ estado: "falta", bloquea: true });
    expect(item({ ...listo, inngest: false, produccion: false }, "inngest")).toMatchObject({ estado: "aviso", bloquea: false });
  });

  it("lo manual queda pendiente hasta que se tilda, y no frena", () => {
    const e = { ...listo, hechos: [] };
    expect(evaluar(e).filter((i) => i.estado === "manual").map((i) => i.id)).toEqual(MANUALES.map((m) => m.id));
    expect(bloqueantes(evaluar(e))).toEqual([]);
  });
});

describe("las claves guardadas", () => {
  it("se cifran, no se leen con otra clave y no aceptan cambios", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-de-prueba");
    const guardado = cifrar("APP_USR-123");
    expect(guardado).not.toContain("APP_USR");
    expect(descifrar(guardado)).toBe("APP_USR-123");
    expect(cifrar("APP_USR-123")).not.toBe(guardado);
    const partes = guardado.split(".");
    partes[3] = Buffer.from("APP_USR-999").toString("base64url");
    expect(descifrar(partes.join("."))).toBeNull();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "otra");
    expect(descifrar(guardado)).toBeNull();
  });
});
