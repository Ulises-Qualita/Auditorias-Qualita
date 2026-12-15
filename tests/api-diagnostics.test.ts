import { beforeEach, describe, expect, it, vi } from "vitest";

import { supabaseFalso, type Resultado } from "./helpers/supabase";

/** POST /api/diagnostics y GET /api/diagnostics/[id]/status: todas las salidas
 *  de error del alta pública y del polling. */

const estado = vi.hoisted(() => ({
  tablas: {} as Record<string, Resultado | (() => Resultado)>,
  cliente: null as ReturnType<typeof import("./helpers/supabase").supabaseFalso> | null,
  send: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => estado.cliente,
}));
vi.mock("@/lib/inngest/client", () => ({
  inngest: { send: estado.send },
  diagnosticRequested: { create: (data: unknown) => ({ name: "diagnostic/requested", data }) },
}));

const { POST } = await import("@/app/api/diagnostics/route");
const { GET } = await import("@/app/api/diagnostics/[id]/status/route");

const valido = {
  name: "Acme",
  website: "https://acme.com.ar",
  industry: "Industria",
  province: "Bahía Blanca, Buenos Aires",
  client_type: "minorista",
  contact_name: "Uli",
  contact_email: "Uli@Acme.com",
};

function pedido(body: unknown, crudo = false) {
  return new Request("http://localhost/api/diagnostics", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: crudo ? (body as string) : JSON.stringify(body),
  });
}

function configurar(tablas: Record<string, Resultado | (() => Resultado)>) {
  estado.tablas = tablas;
  estado.cliente = supabaseFalso(tablas);
}

beforeEach(() => {
  estado.send.mockReset().mockResolvedValue({ ids: ["evt"] });
  configurar({
    companies: { data: { id: "c1" } },
    diagnostics: { data: { id: "d1" } },
    share_tokens: { data: { token: "t1" } },
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("POST /api/diagnostics — validación", () => {
  it("rechaza un body que no es JSON con 400", async () => {
    const res = await POST(pedido("{no es json", true));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Body inválido" });
  });

  it("rechaza un body JSON que no es un objeto", async () => {
    const res = await POST(pedido(null));
    expect(res.status).toBe(400);
  });

  it.each([
    ["name", "Falta el nombre de la empresa"],
    ["website", "Falta el sitio web"],
    ["industry", "Falta el rubro"],
    ["province", "Falta la localidad"],
    ["client_type", "Falta a quién le vende"],
    ["contact_name", "Falta tu nombre"],
    ["contact_email", "Falta tu email"],
  ])("sin %s devuelve un mensaje legible", async (campo, mensaje) => {
    const body: Record<string, unknown> = { ...valido };
    delete body[campo];
    const res = await POST(pedido(body));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(mensaje);
  });

  it("un campo con solo espacios cuenta como vacío", async () => {
    const res = await POST(pedido({ ...valido, name: "   " }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Falta el nombre de la empresa");
  });

  it("rechaza un email inválido", async () => {
    const res = await POST(pedido({ ...valido, contact_email: "no-es-email" }));
    expect((await res.json()).error).toBe("El email no es válido");
  });

  it("rechaza un sitio que no es URL", async () => {
    const res = await POST(pedido({ ...valido, website: "acme" }));
    expect((await res.json()).error).toBe("El sitio no es una URL válida");
  });

  it("rechaza un client_type fuera de la lista", async () => {
    const res = await POST(pedido({ ...valido, client_type: "otro" }));
    expect(res.status).toBe(400);
  });

  it("rechaza más de 20 competidores y competidores larguísimos", async () => {
    const muchos = await POST(pedido({ ...valido, competidores: Array(21).fill("a.com") }));
    expect(muchos.status).toBe(400);
    const largo = await POST(pedido({ ...valido, competidores: ["x".repeat(161)] }));
    expect(largo.status).toBe(400);
  });

  it("ninguna validación toca la base", async () => {
    await POST(pedido({ ...valido, contact_email: "mal" }));
    expect(estado.cliente!.from).not.toHaveBeenCalled();
  });
});

describe("POST /api/diagnostics — honeypot", () => {
  it("un bot recibe 200 y no se escribe nada ni se encola nada", async () => {
    const res = await POST(pedido({ ...valido, company_website_url: "http://spam" }));
    expect(res.status).toBe(200);
    expect(estado.cliente!.from).not.toHaveBeenCalled();
    expect(estado.send).not.toHaveBeenCalled();
  });

  it("el honeypot vacío o con espacios no frena a un humano", async () => {
    const res = await POST(pedido({ ...valido, company_website_url: "  " }));
    expect(res.status).toBe(201);
  });
});

describe("POST /api/diagnostics — errores de la base y de Inngest", () => {
  it("email repetido (23505) → 409", async () => {
    configurar({ companies: { error: { code: "23505", message: "duplicate" } } });
    const res = await POST(pedido(valido));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("Este email ya generó un diagnóstico.");
  });

  it("otro error al crear la empresa → 500 sin filtrar el detalle de Postgres", async () => {
    configurar({ companies: { error: { code: "XX000", message: "secreto interno" } } });
    const res = await POST(pedido(valido));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secreto");
  });

  it("si falla el diagnóstico → 500", async () => {
    configurar({
      companies: { data: { id: "c1" } },
      diagnostics: { error: { code: "XX000", message: "x" } },
    });
    const res = await POST(pedido(valido));
    expect(res.status).toBe(500);
  });

  it("si falla el diagnóstico, la empresa recién creada se borra para que el email pueda reintentar", async () => {
    configurar({
      companies: { data: { id: "c1" } },
      diagnostics: { error: { code: "XX000", message: "x" } },
    });
    await POST(pedido(valido));
    const borrados = estado.cliente!.llamadas.filter(
      (l) => l.tabla === "companies" && l.metodo === "delete",
    );
    expect(borrados).toHaveLength(1);
  });

  it("si Inngest no recibe el evento igual devuelve 201 (queda en pending)", async () => {
    estado.send.mockRejectedValue(new Error("Dev Server caído"));
    const res = await POST(pedido(valido));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ diagnosticId: "d1", token: "t1" });
  });

  it("el email se guarda en minúsculas (el índice único es case-insensitive)", async () => {
    await POST(pedido(valido));
    const insert = estado.cliente!.llamadas.find(
      (l) => l.tabla === "companies" && l.metodo === "insert",
    );
    expect((insert!.args[0] as { contact_email: string }).contact_email).toBe("uli@acme.com");
  });
});

describe("GET /api/diagnostics/[id]/status", () => {
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;

  it("id inexistente → 404", async () => {
    configurar({ diagnostics: { data: null } });
    const res = await GET(new Request("http://x"), ctx("nada"));
    expect(res.status).toBe(404);
  });

  it("error de Postgres (p. ej. id que no es uuid) → 404, no 500", async () => {
    configurar({ diagnostics: { error: { code: "22P02", message: "invalid uuid" } } });
    const res = await GET(new Request("http://x"), ctx("no-uuid"));
    expect(res.status).toBe(404);
  });

  it("no expone results y no se cachea", async () => {
    configurar({
      diagnostics: { data: { status: "preliminary", updated_at: null, share_tokens: [{ token: "t" }], results: { x: 1 } } },
    });
    const res = await GET(new Request("http://x"), ctx("d1"));
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ status: "preliminary", token: "t", transcurridoMs: null });
  });

  it("transcurridoMs nunca es negativo aunque updated_at venga del futuro", async () => {
    const futuro = new Date(Date.now() + 60_000).toISOString();
    configurar({ diagnostics: { data: { status: "analyzing", updated_at: futuro, share_tokens: null } } });
    const res = await GET(new Request("http://x"), ctx("d1"));
    expect((await res.json()).transcurridoMs).toBe(0);
  });
});
