import { beforeEach, describe, expect, it, vi } from "vitest";

import { supabaseFalso } from "./helpers/supabase";

/** Un evento repetido de Inngest no puede pisar un informe ya terminado (y
 *  menos uno revisado y enviado al cliente), ni volver a pagar el análisis. */

const s = vi.hoisted(() => ({ cliente: null as unknown }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => s.cliente }));
const collect = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analysis/collect", async (original) => ({
  ...(await original<typeof import("@/lib/analysis/collect")>()),
  collect,
}));

const { prepararAnalisis } = await import("@/lib/analysis/analyze");

beforeEach(() => collect.mockReset());

describe("prepararAnalisis con un diagnóstico ya terminado", () => {
  it.each(["preliminary", "sent"])("en '%s' no lo toca ni recolecta", async (status) => {
    const cliente = supabaseFalso({
      diagnostics: { data: { id: "d1", status, company_id: "c1", companies: { name: "Acme" } } },
    });
    s.cliente = cliente;

    const r = await prepararAnalisis("d1", { marcarFalloTransitorio: false });

    expect(r).toMatchObject({ ok: false, retriable: false });
    expect(cliente.llamadas.some((l) => l.metodo === "update")).toBe(false);
    expect(collect).not.toHaveBeenCalled();
  });

  it("un diagnóstico inexistente es un fallo permanente, no se reintenta", async () => {
    s.cliente = supabaseFalso({ diagnostics: { error: { code: "PGRST116", message: "0 rows" } } });
    const r = await prepararAnalisis("d1", { marcarFalloTransitorio: false });
    expect(r).toMatchObject({ ok: false, retriable: false });
  });

  it("un error de la base sí se reintenta", async () => {
    s.cliente = supabaseFalso({ diagnostics: { error: { code: "08006", message: "conexión" } } });
    const r = await prepararAnalisis("d1", { marcarFalloTransitorio: false });
    expect(r).toMatchObject({ ok: false, retriable: true });
  });
});
