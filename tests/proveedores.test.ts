import { beforeEach, describe, expect, it, vi } from "vitest";

/** El aviso de cupo del panel. El módulo guarda la respuesta en memoria: cada
 *  test lo importa de nuevo. */

const avisos = async (serpapi: Response | Error, apify: Response | Error) => {
  vi.resetModules();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const r = url.includes("serpapi") ? serpapi : apify;
      if (r instanceof Error) throw r;
      return r;
    }),
  );
  return (await import("@/lib/consola/proveedores")).avisosDeProveedores();
};
const serpapi = (queda: number) =>
  Response.json({ api_key: "secreta", account_email: "x@y.com", searches_per_month: 250, total_searches_left: queda });
const apify = (usado: number) =>
  Response.json({
    data: {
      monthlyUsageCycle: { endAt: "2027-01-15T12:00:00.000Z" },
      limits: { maxMonthlyUsageUsd: 5 },
      current: { monthlyUsageUsd: usado },
    },
  });

beforeEach(() => {
  vi.stubEnv("SERPAPI_API_KEY", "secreta");
  vi.stubEnv("APIFY_TOKEN", "secreto");
});

describe("consumoDeProveedores", () => {
  const consumo = async (serpapi: Response | Error, apify: Response | Error) => {
    await avisos(serpapi, apify);
    return (await import("@/lib/consola/proveedores")).consumoDeProveedores();
  };

  it("trae lo usado, lo que queda y cuándo se renueva, sin datos de la cuenta", async () => {
    const cuenta = { api_key: "secreta", account_email: "x@y.com", searches_per_month: 250 };
    const { lecturas } = await consumo(
      Response.json({ ...cuenta, total_searches_left: 224, this_month_usage: 26, plan_renewal_date: "2027-01-17" }),
      apify(0.5),
    );
    expect(lecturas.SerpApi).toEqual({ unidad: "busquedas", usado: 26, queda: 224, total: 250, renueva: "17/1" });
    expect(lecturas.Apify).toEqual({ unidad: "usd", usado: 0.5, queda: 4.5, total: 5, renueva: "15/1" });
    expect(JSON.stringify(lecturas)).not.toMatch(/secret|x@y/);
  });

  it("distingue sin clave, clave rechazada y sin respuesta", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "");
    expect((await consumo(serpapi(1), new Response("", { status: 401 }))).lecturas).toEqual({ SerpApi: "sin_clave", Apify: "clave" });
    vi.stubEnv("SERPAPI_API_KEY", "secreta");
    expect((await consumo(new Error("red"), apify(1))).lecturas.SerpApi).toBeNull();
  });
});

describe("avisosDeProveedores", () => {
  it("con cupo no avisa nada", async () => {
    expect(await avisos(serpapi(200), apify(1))).toEqual([]);
  });

  it("avisa cuando se terminó y cuando queda poco, sin exponer la cuenta", async () => {
    const lista = await avisos(serpapi(0), apify(4.8));
    expect(lista.map((a) => [a.proveedor, a.nivel])).toEqual([["SerpApi", "agotado"], ["Apify", "poco"]]);
    expect(lista[1].detalle).toContain("USD 4,80 de 5,00");
    expect(lista[1].detalle).toContain("15/1");
    expect(JSON.stringify(lista)).not.toMatch(/secret|x@y/);
  });

  it("avisa si rechazan la clave", async () => {
    const lista = await avisos(new Response("", { status: 401 }), apify(0));
    expect(lista).toMatchObject([{ proveedor: "SerpApi", nivel: "clave" }]);
  });

  it("si el proveedor no responde, no inventa un aviso", async () => {
    expect(await avisos(new Error("red"), new Response("", { status: 500 }))).toEqual([]);
  });

  it("sin claves no consulta", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "");
    vi.stubEnv("APIFY_TOKEN", "");
    expect(await avisos(serpapi(0), apify(5))).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });
});
