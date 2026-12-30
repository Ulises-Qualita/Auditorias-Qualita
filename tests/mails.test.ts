import { beforeEach, describe, expect, it, vi } from "vitest";

import { supabaseFalso } from "./helpers/supabase";

/** El mail de prueba de la consola y el informe ficticio al que apunta. Sin
 *  red: fetch está reemplazado y Resend nunca se toca. */

const s = vi.hoisted(() => ({
  user: { email: "ulises@qualita.studio" } as { email?: string } | null,
  base: null as ReturnType<typeof import("./helpers/supabase").supabaseFalso> | null,
}));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => s.base }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({ from: (t: string) => s.base!.from(t), auth: { getUser: async () => ({ data: { user: s.user } }) } }),
}));

const { configuracionFaltante, conNombre } = await import("@/lib/email/informeListo");
const { enviarMailDePrueba: enviarEjemplo, datosDeEjemplo } = await import("@/lib/email/prueba");
const { armarEjemplo, mailInformeListo, mailPagoRecibido, TIPOS_MAIL } = await import("@/lib/email/contenidos");
const { FIRMA_ORIGINAL, TEXTOS_ORIGINALES, validarFirma, validarTextos } = await import("@/lib/email/textos");
const { textosDe } = await import("@/lib/email/guardados");
const { enviarLinkFormulario } = await import("@/lib/email/pagos");
const { informeDeEjemplo } = await import("@/lib/diagnostico/ejemplo");
const { parseResults } = await import("@/lib/diagnostico/results");
const { enviarPrueba, guardarFirma, guardarTextos } = await import("@/app/(consola)/app/mails/actions");

const fetchFalso = vi.fn();
const BASE = "https://app.qualita.studio";
const edicion = { textos: TEXTOS_ORIGINALES.informe, firma: FIRMA_ORIGINAL, base: BASE };
const borrador = { textos: TEXTOS_ORIGINALES.pago, firma: FIRMA_ORIGINAL };
const enviarMailDePrueba = (para: string, tipo: "informe") => enviarEjemplo(para, tipo, TEXTOS_ORIGINALES, FIRMA_ORIGINAL);

beforeEach(() => {
  s.user = { email: "ulises@qualita.studio" };
  s.base = supabaseFalso();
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
    const r = await enviarMailDePrueba("x@y.com", "informe");
    expect(r).toEqual({ enviado: true, id: "re_123" });
    const cuerpo = cuerpoEnviado();
    expect(cuerpo.to).toEqual(["x@y.com"]);
    expect(cuerpo.subject).toBe("[Prueba] La auditoría digital de Metalúrgica Ejemplo está lista");
    expect(cuerpo.html).toContain('href="https://app.qualita.studio/d/ejemplo"');
    expect(cuerpo.text).toContain(`${informeDeEjemplo().score} de 100`);
  });

  it("cada prueba lleva su propia clave de idempotencia (si no, Resend descarta las repetidas)", async () => {
    await enviarMailDePrueba("x@y.com", "informe");
    await enviarMailDePrueba("x@y.com", "informe");
    const claves = fetchFalso.mock.calls.map((c) => (c[1].headers as Record<string, string>)["Idempotency-Key"]);
    expect(claves[0]).not.toBe(claves[1]);
    expect(headersEnviados().Authorization).toBe("Bearer re_test");
  });

  it("sin configuración no llama a Resend y dice qué falta (sin mostrar valores)", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", " ");
    expect(configuracionFaltante()).toEqual(["RESEND_API_KEY", "EMAIL_FROM"]);
    const r = await enviarMailDePrueba("x@y.com", "informe");
    expect(r).toEqual({ enviado: false, motivo: "Falta configurar RESEND_API_KEY, EMAIL_FROM" });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("un rechazo de Resend (dominio sin verificar) vuelve con su motivo", async () => {
    fetchFalso.mockResolvedValue(Response.json({ message: "The domain is not verified" }, { status: 403 }));
    const r = await enviarMailDePrueba("x@y.com", "informe");
    expect(r).toEqual({ enviado: false, motivo: "Resend rechazó el envío (403): The domain is not verified" });
  });

  it("red caída o 5xx no tira: vuelve como fallo para mostrarlo en pantalla", async () => {
    fetchFalso.mockRejectedValue(new TypeError("fetch failed"));
    expect((await enviarMailDePrueba("x@y.com", "informe")).enviado).toBe(false);
    fetchFalso.mockResolvedValue(new Response("", { status: 503 }));
    expect(await enviarMailDePrueba("x@y.com", "informe")).toEqual({ enviado: false, motivo: "Resend respondió 503" });
  });

  it("están los tres mails del flujo, cada uno con su link al recorrido de ejemplo", async () => {
    const links = { pago: "/diagnostico?c=ejemplo", informe: "/d/ejemplo", aviso: "/app/diagnosticos" };
    expect(TIPOS_MAIL).toEqual(Object.keys(links));
    for (const tipo of TIPOS_MAIL) {
      const mail = armarEjemplo(tipo, datosDeEjemplo(), { textos: TEXTOS_ORIGINALES, firma: FIRMA_ORIGINAL, base: BASE });
      const url = `https://app.qualita.studio${links[tipo]}`;
      expect(mail.html).toContain(`href="${url}"`);
      expect(mail.texto).toContain(url);
      // Un header con logo lo manda a Promociones: imágenes, solo en la firma.
      expect(mail.html.split("border-top")[0]).not.toContain("<img");
      expect(mail.html).not.toMatch(/\{\w+\}|undefined/);
    }
  });
});

describe("contenidos", () => {
  const datos = { contacto: "Ana Paz", empresa: "Acme", puntaje: null, tesis: null, link: "https://a.b/d/t" };

  it("lo que viene de afuera va escapado en el HTML", () => {
    const malo = '<script>"x"</script>';
    const { html } = mailInformeListo({ ...datos, contacto: malo, empresa: malo, tesis: { titular: malo, bajada: malo } }, edicion);
    expect(html).not.toContain("<script>");
  });

  it("informe viejo, sin puntaje ni tesis: sale igual y no anuncia un resultado", () => {
    const { texto } = mailInformeListo(datos, edicion);
    expect(texto).toContain("Hola Ana,");
    expect(texto).not.toMatch(/de 100|resultado|null|undefined/);
  });

  it("el del pago dice el monto que se pagó", () => {
    expect(mailPagoRecibido({ link: "https://a.b", monto: 10 }, { ...edicion, textos: TEXTOS_ORIGINALES.pago }).texto).toContain("tu pago de $10 por");
  });
});

describe("acción enviarPrueba", () => {
  it("email inválido: no envía", async () => {
    expect(await enviarPrueba("no-es-email", "pago", borrador)).toEqual({ ok: false, error: "El email no es válido." });
    expect(await enviarPrueba(42, "pago", borrador)).toEqual({ ok: false, error: "El email no es válido." });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("un mail que no existe: no envía", async () => {
    expect(await enviarPrueba("x@y.com", "otro", borrador)).toEqual({ ok: false, error: "Ese mail no existe." });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("sin sesión del equipo: tira y no envía", async () => {
    s.user = { email: "x@gmail.com" };
    await expect(enviarPrueba("x@y.com", "pago", borrador)).rejects.toThrow("No autorizado.");
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("con sesión: envía y devuelve el id de Resend", async () => {
    expect(await enviarPrueba(" X@Y.com ", "pago", borrador)).toEqual({ ok: true, id: "re_123" });
    expect(cuerpoEnviado().to).toEqual(["x@y.com"]);
  });
});

describe("editar los textos", () => {
  const pago = TEXTOS_ORIGINALES.pago;
  const upserts = () => s.base!.llamadas.filter((l) => l.metodo === "upsert").map((l) => l.args[0] as { key: string; value: string });
  const conGuardado = (value: string) => {
    s.base = supabaseFalso({ app_settings: { data: { key: "x", value } } });
  };

  it("los originales pasan su propia validación", () => {
    for (const tipo of ["pago", "informe"] as const) expect(validarTextos(tipo, TEXTOS_ORIGINALES[tipo]).ok).toBe(true);
    expect(validarFirma(FIRMA_ORIGINAL).ok).toBe(true);
  });

  it("frena variables que no existen, campos vacíos y links que no son https", () => {
    expect(validarTextos("pago", { ...pago, antes: "Hola {empresa}" })).toMatchObject({ ok: false });
    expect(validarTextos("pago", { ...pago, antes: "Hola {toString}" })).toMatchObject({ ok: false });
    expect(validarTextos("pago", { ...pago, boton: " " })).toMatchObject({ ok: false });
    expect(validarTextos("pago", null)).toMatchObject({ ok: false });
    expect(validarFirma({ ...FIRMA_ORIGINAL, web: "javascript:alert(1)" })).toMatchObject({ ok: false });
    expect(validarFirma({ ...FIRMA_ORIGINAL, youtube: "youtube.com/x" })).toMatchObject({ ok: false });
  });

  it("negritas y listas se arman; el HTML escrito a mano no", () => {
    const textos = { ...pago, despues: "1. **Uno**\n2. Dos\n\n<b>no</b>" };
    const { html, texto } = mailPagoRecibido({ link: "https://a.b", monto: 1 }, { ...edicion, textos });
    expect(html).toContain("<strong>Uno</strong></li>");
    expect(html).toContain("&lt;b&gt;no");
    expect(texto).toContain("1. Uno\n2. Dos");
  });

  it("la firma lleva solo las redes cargadas", () => {
    const con = (firma: typeof FIRMA_ORIGINAL) => mailPagoRecibido({ link: "https://a.b", monto: 1 }, { ...edicion, textos: pago, firma }).html;
    expect(con({ ...FIRMA_ORIGINAL, youtube: "" })).not.toContain("youtube.png");
    expect(con({ ...FIRMA_ORIGINAL, youtube: "https://youtube.com/@x" })).toContain(`${BASE}/mail/youtube.png`);
  });

  it("guardar: solo el equipo, y solo si es válido", async () => {
    conGuardado("");
    expect(await guardarTextos("aviso", pago)).toMatchObject({ ok: false });
    expect(await guardarTextos("pago", { ...pago, asunto: "" })).toMatchObject({ ok: false });
    s.user = { email: "x@gmail.com" };
    await expect(guardarTextos("pago", pago)).rejects.toThrow("No autorizado.");
    await expect(guardarFirma(FIRMA_ORIGINAL)).rejects.toThrow("No autorizado.");
    expect(upserts()).toEqual([]);
    s.user = { email: "ulises@qualita.studio" };
    expect(await guardarTextos("pago", { ...pago, asunto: "Nuevo" })).toEqual({ ok: true });
    expect(upserts()[0].key).toBe("mail_pago");
    expect(JSON.parse(upserts()[0].value).asunto).toBe("Nuevo");
  });

  it("el mail real sale con lo guardado", async () => {
    conGuardado(JSON.stringify({ ...pago, asunto: "Editado" }));
    await enviarLinkFormulario({ id: "1", codigo: "c", email: "a@b.com", monto: 90000 });
    expect(cuerpoEnviado().subject).toBe("Editado");
  });

  it("si lo guardado no sirve o la base falla, va el original", async () => {
    for (const roto of ["{", '{"asunto":"solo"}', ""]) {
      conGuardado(roto);
      expect(await textosDe("pago")).toEqual(pago);
    }
    s.base = supabaseFalso({ app_settings: { error: { message: "caída" } } });
    expect(await textosDe("pago")).toEqual(pago);
  });

  it("editado entre dos intentos: Resend avisa que ya salió y no se toma como falla", async () => {
    fetchFalso.mockResolvedValue(Response.json({ name: "invalid_idempotent_request" }, { status: 409 }));
    expect(await enviarLinkFormulario({ id: "1", codigo: "c", email: "a@b.com", monto: 1 })).toEqual({ enviado: true, id: null });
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
