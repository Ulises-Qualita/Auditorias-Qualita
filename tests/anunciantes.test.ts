import { beforeEach, expect, it, vi } from "vitest";

import { ejecutarLecturas, MAX_ANUNCIANTES, registroInicial } from "@/lib/analysis/lecturas";

/** La herramienta ver_anunciantes: quién paga en las búsquedas del comprador. */

const pedir = (...busquedas: string[]) =>
  ({ content: busquedas.map((busqueda, i) => ({ type: "tool_use", id: `t${i}`, name: "ver_anunciantes", input: { busqueda } })) }) as never;

beforeEach(() => {
  vi.stubEnv("SERPAPI_API_KEY", "secreta");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ ads: [{ source: "Rival", displayed_link: "https://www.rival.com › pozo", title: "Pozo" }] })),
  );
});

it("devuelve los anunciantes y respeta el tope, también entre pedidos paralelos", async () => {
  const registro = registroInicial();
  const r = await ejecutarLecturas(pedir("a", "b", "c", "d"), registro, "acme.com");
  expect(JSON.parse(r[0].content as string)).toEqual({
    busqueda: "a",
    estado: "visto",
    anunciantes: [{ nombre: "Rival", dominio: "rival.com", propio: false }],
  });
  expect(r.map((x) => x.is_error ?? false)).toEqual([false, false, false, true]);
  expect(fetch).toHaveBeenCalledTimes(MAX_ANUNCIANTES);
  expect(registro.anunciantes.hechas).toHaveLength(MAX_ANUNCIANTES);
});

it("cuenta las de los steps anteriores, y sin clave no dice que nadie anuncia", async () => {
  const registro = registroInicial();
  registro.anunciantes.previas = MAX_ANUNCIANTES;
  expect((await ejecutarLecturas(pedir("a"), registro, null))[0].is_error).toBe(true);

  vi.stubEnv("SERPAPI_API_KEY", "");
  const [sinClave] = await ejecutarLecturas(pedir("a"), registroInicial(), null);
  expect(JSON.parse(sinClave.content as string).estado).toBe("no_consultado");
});
