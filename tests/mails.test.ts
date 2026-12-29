import { beforeEach, describe, expect, it, vi } from "vitest";

/** El mail de prueba de la consola y el informe ficticio al que apunta. Sin
 *  red: fetch está reemplazado y Resend nunca se toca. */

const s = vi.hoisted(() => ({ user: { email: "ulises@qualita.studio" } as { email?: string } | null }));

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({ auth: { getUser: async () => ({ data: { user: s.user } }) } }),
}));

const { enviarMailDePrueba, configuracionFaltante, conNombre } = await import("@/lib/email/informeListo");
const { informeDeEjemplo } = await import("@/lib/diagnostico/ejemplo");
const { parseResults } = await import("@/lib/diagnostico/results");
const { enviarPrueba } = await import("@/app/(consola)/app/mails/actions");

const fetchFalso = vi.fn();
const ejemplo = { empresa: "Metalúrgica Ejemplo", score: 52 };

beforeEach(() => {
  s.user = { email: "ulises@qualita.studio" };
  fetchFalso.mockReset().mockResolvedValue(Response.json({ id: "re_123" }));
  vi.stubGlobal("fetch", fetchFalso);
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("EMAIL_FROM", "Qualita <hola@qualita.studio>");
  vi.stubEnv("APP_URL", "https://app.qualita.studio/");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const cuerpoEnviado = () => JSON.parse(fetchFalso.mock.calls[0][1].body as string);
const headersEnviados = () => fetchFalso.mock.calls[0][1].headers as Record<string, string>;

describe("informe de ejemplo", () => {
  it("cumple el esquema que lee /d/[token] (si no, el link mostraría la pantalla de error)", () => {
    const { informe } = informeDeEjemplo();
    expect(parseResults(informe.results)).not.toBeNull();
  });

  it("tiene puntaje", () => {
    const { score } = informeDeEjemplo();
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(100);
  });
});

describe("enviarMailDePrueba", () => {
  it("manda el mail real marcado como prueba, con el link a /d/ejemplo", async () => {
    const r = await enviarMailDePrueba("x@y.com", ejemplo);
    expect(r).toEqual({ enviado: true, id: "re_123" });
    const cuerpo = cuerpoEnviado();
    expect(cuerpo.to).toEqual(["x@y.com"]);
    expect(cuerpo.subject).toBe("[Prueba] Tu diagnóstico digital de Metalúrgica Ejemplo");
    expect(cuerpo.html).toContain('href="https://app.qualita.studio/d/ejemplo"');
    expect(cuerpo.text).toContain("52 de 100");
  });

  it("cada prueba lleva su propia clave de idempotencia (si no, Resend descarta las repetidas)", async () => {
    await enviarMailDePrueba("x@y.com", ejemplo);
    await enviarMailDePrueba("x@y.com", ejemplo);
    const claves = fetchFalso.mock.calls.map((c) => (c[1].headers as Record<string, string>)["Idempotency-Key"]);
    expect(claves[0]).not.toBe(claves[1]);
    expect(headersEnviados().Authorization).toBe("Bearer re_test");
  });

  it("sin configuración no llama a Resend y dice qué falta (sin mostrar valores)", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", " ");
    expect(configuracionFaltante()).toEqual(["RESEND_API_KEY", "EMAIL_FROM"]);
    const r = await enviarMailDePrueba("x@y.com", ejemplo);
    expect(r).toEqual({ enviado: false, motivo: "Falta configurar RESEND_API_KEY, EMAIL_FROM" });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("un rechazo de Resend (dominio sin verificar) vuelve con su motivo", async () => {
    fetchFalso.mockResolvedValue(Response.json({ message: "The domain is not verified" }, { status: 403 }));
    const r = await enviarMailDePrueba("x@y.com", ejemplo);
    expect(r).toEqual({ enviado: false, motivo: "Resend rechazó el envío (403): The domain is not verified" });
  });

  it("red caída o 5xx no tira: vuelve como fallo para mostrarlo en pantalla", async () => {
    fetchFalso.mockRejectedValue(new TypeError("fetch failed"));
    expect((await enviarMailDePrueba("x@y.com", ejemplo)).enviado).toBe(false);
    fetchFalso.mockResolvedValue(new Response("", { status: 503 }));
    expect(await enviarMailDePrueba("x@y.com", ejemplo)).toEqual({ enviado: false, motivo: "Resend respondió 503" });
  });

  it("el nombre de la empresa va escapado en el HTML", async () => {
    await enviarMailDePrueba("x@y.com", { empresa: '<script>"x"</script>', score: null });
    expect(cuerpoEnviado().html).not.toContain("<script>");
  });
});

describe("acción enviarPrueba", () => {
  it("email inválido: no envía", async () => {
    expect(await enviarPrueba("no-es-email")).toEqual({ ok: false, error: "El email no es válido." });
    expect(await enviarPrueba(42)).toEqual({ ok: false, error: "El email no es válido." });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("sin sesión del equipo: tira y no envía", async () => {
    s.user = { email: "x@gmail.com" };
    await expect(enviarPrueba("x@y.com")).rejects.toThrow("No autorizado.");
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("con sesión: envía y devuelve el id de Resend", async () => {
    expect(await enviarPrueba(" X@Y.com ")).toEqual({ ok: true, id: "re_123" });
    expect(cuerpoEnviado().to).toEqual(["x@y.com"]);
  });
});

describe("remitente", () => {
  it("siempre sale como Qualita Studio, con la dirección de EMAIL_FROM", () => {
    expect(conNombre("auditorias@qualita.studio")).toBe("Qualita Studio <auditorias@qualita.studio>");
    expect(conNombre(" auditorias@qualita.studio ")).toBe("Qualita Studio <auditorias@qualita.studio>");
    expect(conNombre("auditorias <auditorias@qualita.studio>")).toBe("Qualita Studio <auditorias@qualita.studio>");
    expect(conNombre("")).toBe("");
  });
});
