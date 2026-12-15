import { beforeEach, describe, expect, it, vi } from "vitest";

import { fetchSite } from "@/lib/analysis/collectors/fetchSite";

/** fetchSite nunca tira: cada fallo vuelve como `{ ok: false, error }`. Y en
 *  modo `soloPublico` no le pega a nada que no sea internet público. Ningún
 *  test sale a la red: fetch está reemplazado. */

const fetchFalso = vi.fn();

beforeEach(() => {
  fetchFalso.mockReset();
  vi.stubGlobal("fetch", fetchFalso);
});

function html(cuerpo = "<html><head><title>x</title></head></html>", init: ResponseInit = {}) {
  return new Response(cuerpo, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
    ...init,
  });
}

describe("fetchSite — entradas inválidas", () => {
  it("URL que no parsea", async () => {
    const r = await fetchSite("no es una url");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/no es válida/);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it.each(["file:///etc/passwd", "ftp://acme.com", "javascript:alert(1)", "data:text/html,hola"])(
    "rechaza el protocolo de %s",
    async (url) => {
      const r = await fetchSite(url);
      expect(r.ok).toBe(false);
      expect(r.error).toMatch(/Protocolo no soportado/);
      expect(fetchFalso).not.toHaveBeenCalled();
    },
  );
});

describe("fetchSite — respuestas con error", () => {
  it("un 500 vuelve como error con el status", async () => {
    fetchFalso.mockResolvedValue(html("caído", { status: 500 }));
    const r = await fetchSite("https://acme.com");
    expect(r).toMatchObject({ ok: false, status: 500, error: "El sitio respondió 500" });
  });

  it("una respuesta que no es HTML no se parsea", async () => {
    fetchFalso.mockResolvedValue(
      new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
    );
    const r = await fetchSite("https://acme.com");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/no es HTML/);
  });

  it("timeout → mensaje legible", async () => {
    fetchFalso.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    const r = await fetchSite("https://acme.com");
    expect(r.error).toBe("El sitio no respondió en 10 segundos");
  });

  it.each([
    ["ENOTFOUND", "El dominio no resuelve por DNS"],
    ["ECONNREFUSED", "El servidor rechazó la conexión"],
    ["CERT_HAS_EXPIRED", "Problema con el certificado del sitio (CERT_HAS_EXPIRED)"],
  ])("error de red %s", async (code, mensaje) => {
    fetchFalso.mockRejectedValue(Object.assign(new TypeError("fetch failed"), { cause: { code } }));
    const r = await fetchSite("https://acme.com");
    expect(r.error).toBe(mensaje);
  });

  it("un error que no es Error tampoco tira", async () => {
    fetchFalso.mockRejectedValue("string suelto");
    const r = await fetchSite("https://acme.com");
    expect(r).toMatchObject({ ok: false, error: "No se pudo acceder al sitio" });
  });

  it("corta el body en 3 MB en vez de leerlo entero", async () => {
    const enorme = "<p>" + "a".repeat(5_000_000);
    fetchFalso.mockResolvedValue(html(enorme));
    const r = await fetchSite("https://acme.com");
    expect(r.ok).toBe(true);
    expect(r.html!.length).toBeLessThan(5_000_000);
  });
});

describe("fetchSite — soloPublico (anti-SSRF)", () => {
  it.each([
    "http://localhost:3000/",
    "http://intranet.local/",
    "http://127.0.0.1/",
    "http://10.0.0.5/",
    "http://172.16.3.4/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/",
    "http://0.0.0.0/",
    "http://2130706433/", // 127.0.0.1 en decimal: la URL lo normaliza
    "http://[::1]/",
    "http://[fd00::1]/",
    "http://[fe80::1]/",
  ])("bloquea %s sin pedirlo", async (url) => {
    const r = await fetchSite(url, { soloPublico: true });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/dirección interna/);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it.each([
    "http://[::ffff:127.0.0.1]/", // IPv4 mapeada: la URL la reescribe como ::ffff:7f00:1
    "http://[::ffff:169.254.169.254]/",
    "http://[::127.0.0.1]/", // IPv4 compatible (obsoleta)
    "http://[64:ff9b::7f00:1]/", // NAT64 hacia 127.0.0.1
  ])("bloquea la IPv6 que esconde una IPv4 interna: %s", async (url) => {
    const r = await fetchSite(url, { soloPublico: true });
    expect(r.error).toMatch(/dirección interna/);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("bloquea un redirect desde un sitio público hacia una IP interna", async () => {
    fetchFalso.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } }),
    );
    const r = await fetchSite("http://93.184.216.34/", { soloPublico: true });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/dirección interna/);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it("bloquea un redirect a otro protocolo", async () => {
    fetchFalso.mockResolvedValueOnce(
      new Response(null, { status: 301, headers: { location: "file:///etc/passwd" } }),
    );
    const r = await fetchSite("http://93.184.216.34/", { soloPublico: true });
    expect(r.error).toMatch(/protocolo no soportado/);
  });

  it("corta una cadena de redirects infinita", async () => {
    fetchFalso.mockImplementation(async () =>
      new Response(null, { status: 302, headers: { location: "http://93.184.216.34/otra" } }),
    );
    const r = await fetchSite("http://93.184.216.34/", { soloPublico: true });
    expect(r.error).toBe("Demasiados redirects");
    expect(fetchFalso).toHaveBeenCalledTimes(6);
  });

  it("deja pasar una IP pública", async () => {
    fetchFalso.mockResolvedValueOnce(html());
    const r = await fetchSite("http://93.184.216.34/", { soloPublico: true });
    expect(r.ok).toBe(true);
  });
});
