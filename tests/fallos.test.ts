import { beforeEach, expect, it, vi, type MockInstance } from "vitest";

import { supabaseFalso } from "./helpers/supabase";

/** Una auditoría paga que falla: se relanza sola una vez y después se avisa. */

const estado = vi.hoisted(() => ({
  cliente: null as ReturnType<typeof import("./helpers/supabase").supabaseFalso> | null,
  aviso: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => estado.cliente }));
vi.mock("@/lib/email/pagos", () => ({ avisarEquipo: estado.aviso, enviarLinkFormulario: vi.fn() }));

const { inngest } = await import("@/lib/inngest/client");
const { runAnalysisFn } = await import("@/lib/inngest/functions");
let enviar: MockInstance;

const ID = "0b0e8a52-6f0c-4c47-9d5e-3f1f0a4b7c11";

async function fallar(diagnostico: Record<string, unknown>, reintentoLibre: boolean) {
  estado.cliente = supabaseFalso({
    diagnostics: {
      data: { origen: "formulario", results: { error: "sitio caído" }, companies: { name: "Acme", contact_email: "a@b.com" }, ...diagnostico },
    },
    pagos: { data: reintentoLibre ? { id: "p1" } : null },
  });
  const { onFailure } = (runAnalysisFn as unknown as { opts: { onFailure: (c: unknown) => Promise<void> } }).opts;
  await onFailure({
    event: { data: { event: { data: { diagnosticId: ID } } } },
    error: new Error("x"),
    step: { run: (_id: string, fn: () => unknown) => fn() },
  });
}
const relanzados = () =>
  estado.cliente!.llamadas.filter((l) => l.metodo === "update" && (l.args[0] as { status?: string }).status === "pending").length;

beforeEach(() => {
  estado.aviso.mockReset().mockResolvedValue({ enviado: true });
  // Acá y no arriba: vitest restaura los espías antes de cada test.
  enviar = vi.spyOn(inngest, "send").mockResolvedValue({ ids: ["e"] });
});

it("la primera vez se relanza sola, 10 minutos después, sin avisar", async () => {
  const antes = Date.now();
  await fallar({ status: "failed" }, true);
  expect(relanzados()).toBe(1);
  const evento = enviar.mock.calls[0][0] as { data: unknown; ts: number };
  expect(evento.data).toEqual({ diagnosticId: ID });
  expect(evento.ts - antes).toBeGreaterThanOrEqual(600_000);
  expect(estado.aviso).not.toHaveBeenCalled();
});

it("si vuelve a fallar avisa al equipo, con el motivo, y no gasta más", async () => {
  await fallar({ status: "failed" }, false);
  expect(enviar).not.toHaveBeenCalled();
  expect(estado.aviso).toHaveBeenCalledOnce();
  expect(JSON.stringify(estado.aviso.mock.calls[0])).toContain("sitio caído");
});

it("si el informe está listo y falló el mail, avisa sin volver a analizar", async () => {
  await fallar({ status: "preliminary" }, true);
  expect(relanzados()).toBe(0);
  expect(enviar).not.toHaveBeenCalled();
  expect(estado.aviso.mock.calls[0][0]).toContain("el mail no salió");
});

it("una interna no se relanza ni avisa", async () => {
  await fallar({ status: "failed", origen: "consola" }, true);
  expect(enviar).not.toHaveBeenCalled();
  expect(estado.aviso).not.toHaveBeenCalled();
});
