import { beforeEach, describe, expect, it, vi } from "vitest";

/** La recolección de la home del cliente. El sitio lo escribe cualquiera en el
 *  form público, así que es tan poco confiable como una URL elegida por el
 *  modelo: tiene que descargarse con el mismo blindaje anti-SSRF. */

const fetchSite = vi.hoisted(() => vi.fn());

vi.mock("@/lib/analysis/collectors/fetchSite", () => ({ fetchSite }));
vi.mock("@/lib/analysis/collectors/checkDmarc", async (original) => ({
  ...(await original<typeof import("@/lib/analysis/collectors/checkDmarc")>()),
  checkDmarc: vi.fn(async () => null),
}));

const { collect, normalizarEntrada } = await import("@/lib/analysis/collect");

const sinMedir = { pageSpeed: { ok: false } as never };

beforeEach(() => {
  fetchSite.mockReset().mockResolvedValue({
    ok: false,
    finalUrl: null,
    redirected: false,
    status: null,
    html: null,
    contentType: null,
    elapsedMs: null,
    error: "La URL apunta a una dirección interna",
  });
});

describe("collect — sitio del cliente", () => {
  it("descarga la home en modo soloPublico", async () => {
    await collect({ name: "x", website: "http://169.254.169.254/latest" } as never, sinMedir);
    expect(fetchSite).toHaveBeenCalledWith(expect.any(String), { soloPublico: true });
  });

  it("un fallo de descarga no tira: queda como warning en los facts", async () => {
    const facts = await collect({ name: "x", website: "https://acme.com" } as never, sinMedir);
    expect(facts.fetch.ok).toBe(false);
    expect(facts.seo).toBeNull();
  });

  it("sin sitio no descarga nada", async () => {
    const facts = await collect({ name: "x", website: null } as never, sinMedir);
    expect(fetchSite).not.toHaveBeenCalled();
    expect(facts.warnings[0]).toMatch(/no informó sitio/);
  });
});

describe("normalizarEntrada", () => {
  it.each([
    ["acme.com", "https://acme.com/"],
    ["  http://acme.com  ", "http://acme.com/"],
    ["", null],
    [null, null],
    ["acme", null],
    ["javascript:alert(1)", null],
    ["https://", null],
  ])("%s → %s", (entrada, esperado) => {
    expect(normalizarEntrada(entrada)).toBe(esperado);
  });
});
