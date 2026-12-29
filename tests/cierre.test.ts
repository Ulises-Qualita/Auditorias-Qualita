import { beforeEach, describe, expect, it, vi } from "vitest";

/** Cómo se continúa un turno en el que Claude pidió leer una página y, en la
 *  misma respuesta, dejó una búsqueda sin terminar. La API rechaza con 400 un
 *  texto al lado de esa búsqueda pendiente: así falló una auditoría real. */

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/analysis/lecturas", async (original) => ({
  ...(await original<typeof import("@/lib/analysis/lecturas")>()),
  ejecutarLecturas: vi.fn(async () => [{ type: "tool_result", tool_use_id: "toolu_1", content: "leída" }]),
}));
vi.mock("@/lib/analysis/analyze", async (original) => ({
  ...(await original<typeof import("@/lib/analysis/analyze")>()),
  prepararAnalisis: vi.fn(async () => ({
    ok: true, diagnosticId: "d1", modo: "live", tope: 28, methodVersion: "t",
    company: { name: "Acme", province: null }, facts: { domain: "acme.com" },
  })),
  armarConversacion: vi.fn(async () => ({
    modelo: "claude-opus-5-5", system: "s", herramientas: [], primerMensaje: "hola", conBusqueda: true, tope: 28,
  })),
  gastoPrevio: vi.fn(async () => 0),
  registrarLlamada: vi.fn(async () => {}),
  guardarAnalisis: vi.fn(async () => ({ ok: true, diagnosticId: "d1", scores: {} })),
}));

const { analizarPorPasos } = await import("@/lib/inngest/analisisPorPasos");
const { mensajesDeCierre } = await import("@/lib/analysis/analyze");
const { ejecutarLecturas } = await import("@/lib/analysis/lecturas");

const directo = { type: "direct" };
const mixta = (outputTokens: number) => ({
  stop_reason: "tool_use",
  container: { id: "container_1" },
  content: [
    { type: "server_tool_use", id: "srv_ok", name: "code_execution", input: {}, caller: directo },
    { type: "code_execution_tool_result", tool_use_id: "srv_ok", content: {} },
    { type: "tool_use", id: "toolu_1", name: "leer_pagina", input: { url: "https://rival.com" }, caller: directo },
    { type: "server_tool_use", id: "srv_pend", name: "code_execution", input: {}, caller: directo },
    { type: "server_tool_use", id: "srv_hija", name: "web_search", input: {}, caller: { type: "code_execution_20260120", tool_id: "srv_pend" } },
    { type: "web_search_tool_result", tool_use_id: "srv_hija", content: [], caller: { type: "code_execution_20260120", tool_id: "srv_pend" } },
  ],
  usage: { input_tokens: 0, output_tokens: outputTokens },
});

type Cuerpo = { container?: string; tool_choice?: { type: string }; messages: { role: string; content: { type: string; id?: string }[] }[] };
async function segundoPedido(outputTokens: number): Promise<Cuerpo> {
  const cola = [mixta(outputTokens), { stop_reason: "refusal", content: [], usage: {} }];
  const cuerpos: Cuerpo[] = [];
  const step = {
    run: async (_id: string, fn: () => unknown) => fn(),
    ai: {
      infer: async (_id: string, { body }: { body: Cuerpo }) => {
        cuerpos.push(structuredClone(body));
        return cola.shift();
      },
    },
  };
  await analizarPorPasos(step as never, "d1", null);
  return cuerpos[1];
}
const tipos = (c: Cuerpo, i: number) => c.messages[i].content.map((b) => b.id ?? b.type);

beforeEach(() => {
  vi.stubEnv("AUDITORIA_MAX_USD", "4");
  vi.mocked(ejecutarLecturas).mockClear();
});

describe("un turno con una lectura pedida y una búsqueda pendiente", () => {
  it("con margen, sigue: turno intacto, solo tool_result y el mismo contenedor", async () => {
    const pedido = await segundoPedido(1000);
    expect(tipos(pedido, 1)).toContain("srv_pend");
    expect(tipos(pedido, 2)).toEqual(["tool_result"]);
    expect(pedido.container).toBe("container_1");
    expect(pedido.tool_choice).toBeUndefined();
  });

  it("sin margen, cierra: hace igual la lectura y saca la búsqueda pendiente con lo suyo", async () => {
    const pedido = await segundoPedido(30_000); // USD 0,60: ya no entra la reserva
    expect(ejecutarLecturas).toHaveBeenCalledTimes(1);
    expect(tipos(pedido, 1)).toEqual(["srv_ok", "code_execution_tool_result", "toolu_1"]);
    expect(tipos(pedido, 2)).toEqual(["tool_result", "text"]);
    expect(pedido.tool_choice).toEqual({ type: "none" });
    expect(pedido.container).toBeUndefined();
  });

  it("una búsqueda pausada se cierra sin dejar nada pendiente", () => {
    const pausada = { ...mixta(0), stop_reason: "pause_turn", content: mixta(0).content.filter((b) => b.type !== "tool_use") };
    const [turno, pedido] = mensajesDeCierre(pausada as never, "busquedas");
    expect((turno.content as { type: string }[]).map((b) => b.type)).toEqual(["server_tool_use", "code_execution_tool_result"]);
    expect((pedido.content as { type: string }[]).map((b) => b.type)).toEqual(["text"]);
  });

  it("saca el razonamiento posterior a una búsqueda pendiente y deja el anterior", () => {
    const respuesta = {
      stop_reason: "pause_turn",
      content: [
        { type: "thinking", thinking: "", signature: "a" },
        { type: "server_tool_use", id: "srv_1", name: "web_search", input: {} },
        { type: "thinking", thinking: "", signature: "b" },
        { type: "text", text: "sigo" },
      ],
    };
    const [turno] = mensajesDeCierre(respuesta as never, "busquedas");
    expect(turno.content).toEqual([
      { type: "thinking", thinking: "", signature: "a" },
      { type: "text", text: "sigo" },
    ]);
  });

  it("sin nada pendiente devuelve el turno tal cual", () => {
    const content = [
      { type: "thinking", thinking: "", signature: "a" },
      { type: "text", text: "listo" },
    ];
    const [turno] = mensajesDeCierre({ stop_reason: "tool_use", content } as never, "busquedas");
    expect(turno.content).toEqual(content);
  });
});
