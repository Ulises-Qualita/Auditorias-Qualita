import { beforeEach, describe, expect, it, vi } from "vitest";

/** El análisis por pasos de Inngest, con un `step` falso: cada step.run corre
 *  su función y step.ai.infer devuelve respuestas armadas. Cubre las salidas
 *  de error del loop (tope de gasto, rechazo, truncado, JSON inválido) y la
 *  validación de la respuesta de Claude. */

const m = vi.hoisted(() => ({
  previo: 0,
  guardado: [] as unknown[],
  prep: {
    ok: true,
    diagnosticId: "d1",
    modo: "live",
    tope: 0,
    methodVersion: "test",
    company: { name: "Acme", province: null },
    facts: { domain: "acme.com" },
  } as Record<string, unknown>,
}));

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/analysis/analyze", async (original) => {
  const real = await original<typeof import("@/lib/analysis/analyze")>();
  return {
    ...real,
    prepararAnalisis: vi.fn(async () => m.prep),
    armarConversacion: vi.fn(async () => ({
      modelo: "claude-sonnet-5",
      system: "s",
      herramientas: [],
      primerMensaje: "hola",
      conBusqueda: false,
      tope: 0,
    })),
    gastoPrevio: vi.fn(async () => m.previo),
    registrarLlamada: vi.fn(async () => {}),
    guardarAnalisis: vi.fn(async (_prep: unknown, interpretacion: unknown) => {
      m.guardado.push(interpretacion);
      return { ok: true, diagnosticId: "d1", scores: {} };
    }),
  };
});

const { analizarPorPasos } = await import("@/lib/inngest/analisisPorPasos");
const { validarRespuesta } = await import("@/lib/analysis/analyze");

type Respuesta = { stop_reason: string; content: unknown[]; usage: Record<string, number> };
const texto = (t: string, stop = "end_turn", outputTokens = 1000): Respuesta => ({
  stop_reason: stop,
  content: [{ type: "text", text: t }],
  usage: { input_tokens: 0, output_tokens: outputTokens },
});

function stepFalso(respuestas: Respuesta[]) {
  const cola = [...respuestas];
  return {
    run: vi.fn(async (_id: string, fn: () => unknown) => fn()),
    ai: { infer: vi.fn(async () => cola.shift()) },
  };
}

beforeEach(() => {
  m.previo = 0;
  m.guardado = [];
  vi.stubEnv("AUDITORIA_MAX_USD", "4");
});

const ultimoFallo = () => m.guardado.at(-1) as { ok: boolean; error?: string };

describe("analizarPorPasos — salidas de error", () => {
  it("refusal → fallo permanente con motivo", async () => {
    const step = stepFalso([texto("", "refusal")]);
    await analizarPorPasos(step as never, "d1", null);
    expect(ultimoFallo()).toMatchObject({ ok: false, error: "El modelo declinó responder el análisis" });
  });

  it("max_tokens → fallo explicando que el JSON quedó truncado", async () => {
    const step = stepFalso([texto('{"a":', "max_tokens")]);
    await analizarPorPasos(step as never, "d1", null);
    expect(ultimoFallo().error).toMatch(/max_tokens/);
  });

  it("JSON inválido 4 veces → fallo tras 3 correcciones, sin una 5.ª llamada", async () => {
    const step = stepFalso(Array.from({ length: 6 }, () => texto("esto no es json")));
    await analizarPorPasos(step as never, "d1", null);
    expect(step.ai.infer).toHaveBeenCalledTimes(4);
    expect(ultimoFallo().error).toMatch(/tras 3 correcciones/);
  });

  it("si lo pagado antes ya no deja margen, no llama a Claude", async () => {
    m.previo = 3.9;
    const step = stepFalso([texto("x")]);
    await analizarPorPasos(step as never, "d1", null);
    expect(step.ai.infer).not.toHaveBeenCalled();
    expect(ultimoFallo().ok).toBe(false);
  });

  it("la corrección del JSON respeta el tope POR DIAGNÓSTICO (cuenta lo gastado antes)", async () => {
    // Sonnet 5: reserva de cierre USD 0,92. Previo 2 + 2×0,92 ≤ 4 → arranca.
    // La 1.ª respuesta cuesta USD 1,5 (150.000 tokens de salida) y no valida:
    // 2 + 1,5 + 0,92 > 4, así que la corrección ya no entra en el tope.
    m.previo = 2;
    const step = stepFalso([texto("no json", "end_turn", 150_000), texto("no json")]);
    await analizarPorPasos(step as never, "d1", null);
    expect(step.ai.infer).toHaveBeenCalledTimes(1);
    expect(ultimoFallo().error).toMatch(/tope/i);
  });

  it("si prepararAnalisis falla de forma permanente, corta con NonRetriableError", async () => {
    m.prep = { ok: false, error: "El diagnóstico no existe", retriable: false };
    const step = stepFalso([]);
    await expect(analizarPorPasos(step as never, "d1", null)).rejects.toMatchObject({
      name: "NonRetriableError",
    });
    m.prep = { ok: true, diagnosticId: "d1", modo: "live", tope: 0, methodVersion: "t", company: { name: "Acme" }, facts: { domain: "acme.com" } };
  });

  it("si prepararAnalisis falla de forma transitoria, el step tira para que Inngest reintente", async () => {
    const guardado = m.prep;
    m.prep = { ok: false, error: "red caída", retriable: true };
    const step = stepFalso([]);
    await expect(analizarPorPasos(step as never, "d1", null)).rejects.toThrow("red caída");
    m.prep = guardado;
  });
});

describe("validarRespuesta", () => {
  const msg = (...bloques: unknown[]) => ({ content: bloques }) as never;

  it("respuesta sin texto", () => {
    expect(validarRespuesta(msg())).toMatchObject({ ok: false, error: "la respuesta vino vacía" });
    expect(validarRespuesta(msg({ type: "text", text: "   " }))).toMatchObject({ ok: false });
  });

  it("texto que no es JSON", () => {
    expect(validarRespuesta(msg({ type: "text", text: "Hola!" }))).toMatchObject({ ok: false, esJson: false });
  });

  it("JSON en cercas ```json que no cumple el esquema → error con las rutas", () => {
    const r = validarRespuesta(msg({ type: "text", text: '```json\n{"canales": 1}\n```' }));
    expect(r).toMatchObject({ ok: false, esJson: true });
    expect((r as { error: string }).error).toMatch(/canales/);
  });

  it("prefiere el error del candidato que sí era JSON", () => {
    const r = validarRespuesta(
      msg({ type: "text", text: "Busqué cosas." }, { type: "text", text: '{"x": 1}' }),
    );
    expect(r).toMatchObject({ ok: false, esJson: true });
  });

  it("ignora bloques que no son de texto", () => {
    const r = validarRespuesta(msg({ type: "tool_use", id: "t", name: "x", input: {} }));
    expect(r).toMatchObject({ ok: false, error: "la respuesta vino vacía" });
  });
});
