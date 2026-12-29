import { describe, expect, it, vi } from "vitest";

import {
  acumularUso,
  calcularCosto,
  formatearUsd,
  permisoGasto,
  PRECIOS,
  reservaCierre,
  TOPE_USD_AUDITORIA,
  topeUsdAuditoria,
  usoInicial,
} from "@/lib/analysis/costo";
import { configEsfuerzo, esModeloDisponible, herramientasFijas, MODELOS } from "@/lib/analysis/modelos";
import { conBusquedasRestantes, topeBusquedas } from "@/lib/analysis/websearch";

describe("modelos y precios", () => {
  it("cada modelo elegible tiene precio (si no, el costo se registra en $0 y el tope no frena)", () => {
    for (const { id } of MODELOS) expect(PRECIOS[id], id).toBeDefined();
  });

  it("cada modelo elegible tiene reserva de cierre > 0", () => {
    for (const { id } of MODELOS) expect(reservaCierre(id), id).toBeGreaterThan(0);
  });

  it("no hay ids repetidos en la lista", () => {
    const ids = MODELOS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("esModeloDisponible rechaza ids inventados", () => {
    expect(esModeloDisponible("claude-opus-5-5")).toBe(true);
    expect(esModeloDisponible("gpt-5")).toBe(false);
    expect(esModeloDisponible("")).toBe(false);
  });

  it("configEsfuerzo solo agrega effort a Opus 5.5 y Haiku 5.5", () => {
    expect(configEsfuerzo("claude-opus-5-5")).toEqual({ output_config: { effort: "high" } });
    expect(configEsfuerzo("claude-haiku-5-5")).toEqual({ output_config: { effort: "high" } });
    expect(configEsfuerzo("claude-haiku-4-5")).toEqual({});
    expect(configEsfuerzo("claude-opus-5-6")).toEqual({ output_config: { effort: "high" } });
    expect(configEsfuerzo("claude-sonnet-5-6")).toEqual({ output_config: { effort: "high" } });
    expect(configEsfuerzo("claude-opus-5")).toEqual({});
    // Un prefijo parecido no debe colarse.
    expect(configEsfuerzo("claude-opus-5-50")).toEqual({});
  });
});

describe("costo", () => {
  it("un usage nulo o con campos null suma 0 tokens pero cuenta la llamada", () => {
    const uso = acumularUso(usoInicial("claude-opus-5-5"), null);
    expect(uso).toMatchObject({ llamadas: 1, inputTokens: 0, costoUsd: 0 });
    const uso2 = acumularUso(uso, { input_tokens: null, output_tokens: undefined, server_tool_use: null });
    expect(uso2).toMatchObject({ llamadas: 2, inputTokens: 0, costoUsd: 0 });
  });

  it("calcula el costo con caché y búsquedas", () => {
    const uso = acumularUso(usoInicial("claude-opus-5-5"), {
      input_tokens: 1_000_000,
      output_tokens: 1_000_000,
      cache_read_input_tokens: 1_000_000,
      cache_creation_input_tokens: 1_000_000,
      server_tool_use: { web_search_requests: 10 },
    });
    expect(uso.costoUsd).toBeCloseTo(4 + 20 + 0.2 + 5 + 0.1, 6);
  });

  it("un id con fecha cobra como su alias", () => {
    const base = { llamadas: 1, inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, busquedasWeb: 0 };
    expect(calcularCosto({ ...base, modelo: "claude-haiku-4-5-20251001" })).toBe(1);
  });

  it("un modelo sin precio da $0 en tokens pero cobra las búsquedas", () => {
    const base = { llamadas: 1, inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
    expect(calcularCosto({ ...base, modelo: "desconocido", busquedasWeb: 5 })).toBeCloseTo(0.05, 6);
  });

  it("un uso guardado sin busquedasWeb (anterior a 1.8.0) no da NaN", () => {
    const viejo = { modelo: "claude-opus-5", llamadas: 1, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 } as never;
    expect(calcularCosto(viejo)).toBe(0);
    expect(acumularUso({ ...(viejo as object), costoUsd: 0 } as never, { server_tool_use: { web_search_requests: 2 } }).busquedasWeb).toBe(2);
  });
});

describe("tope de gasto", () => {
  const conCosto = (modelo: string, costoUsd: number) => ({ ...usoInicial(modelo), costoUsd });

  it("seguir / cerrar / cortar según la reserva de cierre", () => {
    const r = reservaCierre("claude-opus-5-5"); // 0,8 + 1,04 = 1,84
    expect(r).toBeCloseTo(1.84, 6);
    expect(permisoGasto(conCosto("claude-opus-5-5", 0), 4)).toBe("seguir");
    expect(permisoGasto(conCosto("claude-opus-5-5", 4 - 2 * r + 0.01), 4)).toBe("cerrar");
    expect(permisoGasto(conCosto("claude-opus-5-5", 4 - r + 0.01), 4)).toBe("cortar");
  });

  it("lo gastado en corridas anteriores (previo) cuenta", () => {
    expect(permisoGasto(conCosto("claude-opus-5-5", 0), 4, 3)).toBe("cortar");
  });

  it.each([
    [undefined, TOPE_USD_AUDITORIA],
    ["", TOPE_USD_AUDITORIA],
    ["abc", TOPE_USD_AUDITORIA],
    ["-5", TOPE_USD_AUDITORIA],
    ["0", TOPE_USD_AUDITORIA],
    ["Infinity", TOPE_USD_AUDITORIA],
    [" 7.5 ", 7.5],
  ])("AUDITORIA_MAX_USD=%s → %s", (valor, esperado) => {
    if (valor === undefined) vi.stubEnv("AUDITORIA_MAX_USD", undefined as never);
    else vi.stubEnv("AUDITORIA_MAX_USD", valor);
    expect(topeUsdAuditoria()).toBe(esperado);
  });

  it("formatearUsd no rompe con null, 0 ni centavos", () => {
    expect(formatearUsd(null)).toBe("—");
    expect(formatearUsd(undefined)).toBe("—");
    expect(formatearUsd(0)).toBe("$0");
    expect(formatearUsd(0.00123)).toBe("$0.0012");
    expect(formatearUsd(0.5)).toBe("$0.500");
    expect(formatearUsd(3.456)).toBe("$3.46");
  });
});

describe("búsquedas web", () => {
  it.each([
    [undefined, 28],
    ["abc", 28],
    ["-1", 28],
    ["0", 0],
    ["500", 40],
    ["12", 12],
  ])("WEBSEARCH_MAX_USES=%s → %s", (valor, esperado) => {
    vi.stubEnv("WEBSEARCH_MAX_USES", valor as never);
    expect(topeBusquedas()).toBe(esperado);
  });

  it("con 0 búsquedas restantes deja max_uses en 1 (la API no acepta sacar la herramienta)", () => {
    const tools = [{ type: "web_search_20260318", name: "web_search", max_uses: 28 }] as never;
    const [web] = conBusquedasRestantes(tools, -3) as { max_uses: number }[];
    expect(web.max_uses).toBe(1);
  });
});

describe("modelos 5.6", () => {
  it("están en la lista y con las herramientas fijas; Opus 5.5 no", () => {
    expect(esModeloDisponible("claude-opus-5-6")).toBe(true);
    expect(esModeloDisponible("claude-sonnet-5-6")).toBe(true);
    expect(herramientasFijas("claude-opus-5-6")).toBe(true);
    expect(herramientasFijas("claude-sonnet-5-6")).toBe(true);
    expect(herramientasFijas("claude-opus-5-5")).toBe(false);
  });
});
