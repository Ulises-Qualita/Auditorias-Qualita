import { beforeEach, describe, expect, it, vi } from "vitest";

import { supabaseFalso, type Resultado } from "./helpers/supabase";

/** Login (callback de OAuth), la autorización de la consola y las server
 *  actions: quien no es del equipo no escribe nada, y el input del browser se
 *  valida antes de tocar la base. */

const s = vi.hoisted(() => ({
  user: null as { email?: string } | null,
  exchangeError: null as unknown,
  signOut: vi.fn(),
  tablas: {} as Record<string, Resultado>,
  cliente: null as unknown,
  send: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => {
    const base = s.cliente as object;
    return Object.assign(base, {
      auth: {
        getUser: async () => ({ data: { user: s.user } }),
        exchangeCodeForSession: async () => ({ error: s.exchangeError }),
        signOut: s.signOut,
      },
    });
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/inngest/client", () => ({
  inngest: { send: s.send },
  diagnosticRequested: { create: (data: unknown) => ({ name: "diagnostic/requested", data }) },
}));

const { exigirEquipo } = await import("@/lib/consola/sesion");
const { GET: callback } = await import("@/app/auth/callback/route");
const acciones = await import("@/app/(consola)/app/diagnosticos/[id]/actions");
const { guardarModelo } = await import("@/app/(consola)/app/configuracion/actions");
const { generarDiagnostico } = await import("@/app/(consola)/app/internos/actions");

const UUID = "3f1c2b9a-1d2e-4f5a-8b6c-7d8e9f0a1b2c";

beforeEach(() => {
  s.user = { email: "ulises@qualita.studio" };
  s.exchangeError = null;
  s.signOut.mockReset();
  s.send.mockReset().mockResolvedValue({});
  s.cliente = supabaseFalso({ diagnostics: { data: { id: UUID, company_id: "c1" } } });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("exigirEquipo", () => {
  it.each([
    [null],
    [{}],
    [{ email: "alguien@gmail.com" }],
    [{ email: "alguien@qualita.studio.ar" }],
    [{ email: "alguien@noqualita.studio" }],
  ])("rechaza %j", async (user) => {
    s.user = user;
    await expect(exigirEquipo()).rejects.toThrow("No autorizado.");
  });

  it("acepta el dominio sin importar mayúsculas y devuelve el email normalizado", async () => {
    s.user = { email: "Ulises@Qualita.Studio" };
    await expect(exigirEquipo()).resolves.toMatchObject({ email: "ulises@qualita.studio" });
  });
});

describe("/auth/callback", () => {
  const ir = (query: string) => callback(new Request(`http://localhost:3000/auth/callback${query}`));

  it("sin code → /login?error=oauth", async () => {
    const res = await ir("?error=access_denied");
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?error=oauth");
  });

  it("canje fallido → /login?error=oauth y el log no incluye el code", async () => {
    s.exchangeError = { code: "bad_code_verifier", status: 400, message: "verifier" };
    const res = await ir("?code=SECRETO123");
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?error=oauth");
    const logueado = JSON.stringify((console.error as unknown as { mock: { calls: unknown[] } }).mock.calls);
    expect(logueado).not.toContain("SECRETO123");
  });

  it("cuenta de otro dominio → cierra la sesión y /login?error=dominio", async () => {
    s.user = { email: "x@gmail.com" };
    const res = await ir("?code=abc");
    expect(s.signOut).toHaveBeenCalled();
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?error=dominio");
  });

  it("cuenta del equipo → /app", async () => {
    const res = await ir("?code=abc");
    expect(res.headers.get("location")).toBe("http://localhost:3000/app");
  });
});

describe("server actions de la consola", () => {
  it.each([
    ["cambiarEstadoLead", () => acciones.cambiarEstadoLead("no-uuid", "nuevo")],
    ["cambiarEstadoLead estado", () => acciones.cambiarEstadoLead(UUID, "inventado")],
    ["marcarRevisado", () => acciones.marcarRevisado("1 or 1=1")],
    ["reintentarAnalisis", () => acciones.reintentarAnalisis("")],
    ["eliminarDiagnostico", () => acciones.eliminarDiagnostico(123 as never)],
  ])("%s con input inválido devuelve error sin tocar la base", async (_n, llamar) => {
    const r = await llamar();
    expect(r).toEqual({ ok: false, error: "Datos inválidos." });
    expect((s.cliente as { from: { mock: { calls: unknown[] } } }).from.mock.calls).toHaveLength(0);
  });

  it.each([
    ["cambiarEstadoLead", () => acciones.cambiarEstadoLead(UUID, "contactado")],
    ["marcarRevisado", () => acciones.marcarRevisado(UUID)],
    ["reintentarAnalisis", () => acciones.reintentarAnalisis(UUID)],
    ["eliminarDiagnostico", () => acciones.eliminarDiagnostico(UUID)],
    ["guardarModelo", () => guardarModelo("claude-opus-5-5")],
  ])("%s sin sesión del equipo tira y no escribe", async (_n, llamar) => {
    s.user = { email: "x@gmail.com" };
    await expect(llamar()).rejects.toThrow("No autorizado.");
    expect((s.cliente as { from: { mock: { calls: unknown[] } } }).from.mock.calls).toHaveLength(0);
    expect(s.send).not.toHaveBeenCalled();
  });

  it("generarDiagnostico sin sesión del equipo no crea nada", async () => {
    s.user = null;
    await expect(generarDiagnostico({ name: "Acme", website: "https://acme.com" })).rejects.toThrow();
    expect(s.send).not.toHaveBeenCalled();
  });

  it("generarDiagnostico guarda el perfil del form nuevo, sin lo que no se cargó", async () => {
    const cliente = supabaseFalso({ companies: { data: { id: "c1" } }, diagnostics: { data: { id: UUID } } });
    s.cliente = cliente;
    await generarDiagnostico({
      name: "Acme",
      website: "https://acme.com",
      red: "acme",
      vende: "Servicio",
      zona: "Otra provincia",
      provincia: "Córdoba",
      facturacion: "",
      equipo: "1 a 2 personas",
      competidores: ["Rival", "", "rival"],
    }).catch(() => {}); // redirect() tira al terminar bien
    const alta = cliente.llamadas.find((l) => l.tabla === "companies" && l.metodo === "insert");
    expect(alta?.args[0]).toEqual({
      name: "Acme",
      website: "https://acme.com",
      industry: "Servicio",
      province: "Córdoba",
      perfil: { red: "@acme", zona: "Córdoba", equipo: "1 a 2 personas" },
      competidores: ["Rival"],
    });
  });

  it("generarDiagnostico rechaza una opción que no está en el form", async () => {
    expect(await generarDiagnostico({ name: "Acme", vende: "Cualquier cosa" })).toMatchObject({ ok: false });
    expect(await generarDiagnostico({ name: "Acme", zona: "Otra provincia" })).toEqual({ ok: false, error: "Falta la provincia" });
  });

  it("guardarModelo rechaza un id fuera de la lista", async () => {
    expect(await guardarModelo("gpt-5")).toEqual({ ok: false, error: "Modelo inválido." });
    expect(await guardarModelo({ id: "x" })).toEqual({ ok: false, error: "Modelo inválido." });
  });

  it("una fila que la RLS no deja actualizar devuelve un error explicativo, no ok", async () => {
    s.cliente = supabaseFalso({ diagnostics: { data: null } });
    const r = await acciones.marcarRevisado(UUID);
    expect(r.ok).toBe(false);
  });

  it("reintentar: si Inngest no recibe el evento, lo avisa", async () => {
    s.send.mockRejectedValue(new Error("caído"));
    const r = await acciones.reintentarAnalisis(UUID);
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/Inngest/);
  });

  it("un error de Postgres vuelve como { ok: false }, no como excepción", async () => {
    s.cliente = supabaseFalso({ diagnostics: { error: { message: "boom" } } });
    await expect(acciones.cambiarEstadoLead(UUID, "contactado")).resolves.toEqual({ ok: false, error: "boom" });
  });
});
