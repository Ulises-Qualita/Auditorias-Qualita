import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { supabaseFalso, type Resultado } from "./helpers/supabase";

/** El cobro: nada se acredita sin que lo confirme la API de Mercado Pago. */

const estado = vi.hoisted(() => ({
  cliente: null as ReturnType<typeof import("./helpers/supabase").supabaseFalso> | null,
  aviso: vi.fn(),
  link: vi.fn(),
  equipo: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => estado.cliente }));
vi.mock("@/lib/consola/sesion", () => ({
  exigirEquipo: estado.equipo,
  esEquipo: () => estado.equipo().then(() => true, () => false),
}));
vi.mock("@/lib/email/pagos", () => ({ avisarEquipo: estado.aviso, enviarLinkFormulario: estado.link }));

const { aplicarPago } = await import("@/lib/pagos/pagos");
const { huellaDe } = await import("@/lib/seguridad/formulario");
const { POST: avisar } = await import("@/app/api/pagos/aviso/route");
const { GET: verSimular, POST: simular } = await import("@/app/api/pagos/simular/route");
const { POST: comprar } = await import("@/app/api/pagos/route");
const { cifrar } = await import("@/lib/seguridad/cifrado");

const ID = "0b0e8a52-6f0c-4c47-9d5e-3f1f0a4b7c11";
const fila = {
  id: ID, codigo: ID, email: "uli@acme.com", monto: 90000, estado: "pendiente",
  mp_payment_id: null, aviso_enviado_en: null, usado_en: null, diagnostic_id: null,
};
const mp = { id: 123, status: "approved", external_reference: ID, transaction_amount: 90000, currency_id: "ARS" };

function base(
  pago: Resultado["data"],
  rpc: { data: unknown; error: unknown } = { data: "ok", error: null },
  otras: Record<string, Resultado> = {},
) {
  estado.cliente = supabaseFalso({ pagos: { data: pago }, app_settings: { data: { value: "abierto" } }, ...otras });
  estado.cliente.rpc.mockResolvedValue(rpc);
}
const cambios = () => estado.cliente!.llamadas.filter((l) => l.metodo === "update").map((l) => l.args[0] as Record<string, unknown>);
const acreditado = () => cambios().some((c) => c.estado === "pagado");

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.stubEnv("MERCADOPAGO_ACCESS_TOKEN", "clave-mp");
  vi.stubEnv("MERCADOPAGO_WEBHOOK_SECRET", "firma");
  vi.stubEnv("APP_URL", "https://app.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-de-prueba");
  estado.equipo.mockReset().mockRejectedValue(new Error("No autorizado."));
  estado.aviso.mockReset().mockResolvedValue({ enviado: true });
  estado.link.mockReset().mockResolvedValue({ enviado: true });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  base(fila);
});

describe("acreditar", () => {
  it("aprobado: acredita y manda el link una vez", async () => {
    await aplicarPago(mp);
    expect(acreditado()).toBe(true);
    expect(estado.link).toHaveBeenCalledOnce();
  });

  it("le avisa al equipo de cada pago; el de prueba lo dice y el simulado no avisa", async () => {
    await aplicarPago(mp);
    expect(estado.aviso).toHaveBeenCalledOnce();
    expect(estado.aviso.mock.calls[0]).toEqual([
      "Nuevo pago en Auditorías: $90.000", [expect.stringContaining("uli@acme.com"), expect.any(String)], `pago-nuevo-${ID}`, "/app/pagos",
    ]);
    base({ ...fila, monto: 10 });
    await aplicarPago({ ...mp, transaction_amount: 10 });
    expect(estado.aviso.mock.calls[1][0]).toBe("Compra de prueba en Auditorías: $10");
    base(fila);
    await aplicarPago({ ...mp, id: "simulado-1" });
    expect(estado.aviso).toHaveBeenCalledTimes(2);
  });

  it.each(["pending", "in_process", "rejected", "cancelled", "authorized"])("%s no acredita", async (status) => {
    await aplicarPago({ ...mp, status });
    expect(cambios()).toEqual([]);
    expect(estado.link).not.toHaveBeenCalled();
  });

  it.each([{ transaction_amount: 900 }, { currency_id: "USD" }])("monto o moneda distintos: no acredita y avisa", async (otro) => {
    await aplicarPago({ ...mp, ...otro });
    expect(acreditado()).toBe(false);
    expect(estado.aviso).toHaveBeenCalledOnce();
  });

  it("un cobro ajeno a la app se ignora", async () => {
    await aplicarPago({ ...mp, external_reference: "pedido-77" });
    await aplicarPago({ ...mp, external_reference: null });
    expect(estado.cliente!.llamadas).toEqual([]);
  });

  it("aviso repetido no manda otro mail; un segundo pago avisa al equipo", async () => {
    base({ ...fila, estado: "pagado", mp_payment_id: "123", aviso_enviado_en: "2026-12-17" });
    await aplicarPago(mp);
    expect(estado.link).not.toHaveBeenCalled();
    await aplicarPago({ ...mp, id: 456 });
    expect(estado.aviso).toHaveBeenCalledOnce();
    expect(cambios()).toEqual([]);
  });

  it("devuelto: cierra ese pago y no otro", async () => {
    await aplicarPago({ ...mp, status: "charged_back" });
    expect(cambios()).toEqual([{ estado: "devuelto" }]);
    expect(estado.cliente!.llamadas.map((l) => l.args)).toContainEqual(["mp_payment_id", "123"]);
  });
});

describe("el aviso de Mercado Pago", () => {
  const pedido = (id: string, { secreto = "firma", tipo = "payment" } = {}) => {
    const v1 = createHmac("sha256", secreto).update(`id:${id};request-id:req-1;ts:1700000000;`).digest("hex");
    return new Request(`https://app.test/api/pagos/aviso?data.id=${id}&type=${tipo}`, {
      method: "POST",
      headers: { "x-signature": `ts=1700000000,v1=${v1}`, "x-request-id": "req-1" },
      body: "{}",
    });
  };
  const api = (res: () => Response) => {
    const f = vi.fn<(...a: unknown[]) => Promise<Response>>(async () => res());
    vi.stubGlobal("fetch", f);
    return f;
  };

  it("firma falsa, ausente o sin clave cargada: no consulta ni acredita", async () => {
    const f = api(() => Response.json(mp));
    expect((await avisar(pedido("123", { secreto: "otra" }))).status).toBe(401);
    expect((await avisar(new Request("https://app.test/api/pagos/aviso?data.id=123&type=payment", { method: "POST" }))).status).toBe(401);
    vi.stubEnv("MERCADOPAGO_WEBHOOK_SECRET", "");
    expect((await avisar(pedido("123"))).status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });

  it("con firma buena pregunta el pago a la API y acredita", async () => {
    const f = api(() => Response.json(mp));
    expect((await avisar(pedido("123"))).status).toBe(200);
    expect(f.mock.calls[0][0]).toBe("https://api.mercadopago.com/v1/payments/123");
    expect(acreditado()).toBe(true);
  });

  it("si la API falla pide que lo reenvíen; si el pago no existe, no", async () => {
    api(() => new Response("{}", { status: 500 }));
    expect((await avisar(pedido("123"))).status).toBe(500);
    api(() => new Response("{}", { status: 404 }));
    expect((await avisar(pedido("123"))).status).toBe(200);
    expect(acreditado()).toBe(false);
  });

  it("otros avisos se contestan y se ignoran", async () => {
    const f = api(() => Response.json(mp));
    expect((await avisar(pedido("123", { tipo: "merchant_order" }))).status).toBe(200);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("simular un pago", () => {
  const pedido = () =>
    new Request("https://app.test/api/pagos/simular", { method: "POST", body: JSON.stringify({ email: "a@b.com" }) });

  it("publicado y sin sesión del equipo: ni se muestra ni se puede usar", async () => {
    vi.stubEnv("NODE_ENV", "production");
    estado.equipo.mockReset().mockRejectedValue(new Error("No autorizado."));
    expect(await (await verSimular()).json()).toEqual({ disponible: false });
    expect((await simular(pedido())).status).toBe(403);
    expect(estado.cliente!.llamadas).toEqual([]);
  });

  it("con sesión del equipo acredita por el mismo camino que un pago real", async () => {
    vi.stubEnv("NODE_ENV", "production");
    estado.equipo.mockReset().mockResolvedValue({ email: "x@qualita.studio" });
    const res = await simular(pedido());
    expect(await res.json()).toEqual({ url: `/pago/${ID}` });
    expect(cambios()[0]).toMatchObject({ estado: "pagado", mp_payment_id: `simulado-${ID}` });
    expect(estado.link).toHaveBeenCalledOnce();
  });
});

describe("empezar una compra", () => {
  const pedido = (body: unknown, headers = {}) =>
    new Request("https://app.test/api/pagos", { method: "POST", headers, body: JSON.stringify(body) });

  it("el precio lo pone el servidor, aunque el pedido traiga otro", async () => {
    const f = vi.fn<(...a: unknown[]) => Promise<Response>>(async () => Response.json({ init_point: "https://mp.test/pagar" }));
    vi.stubGlobal("fetch", f);
    const res = await comprar(pedido({ email: "Uli@Acme.com", monto: 1 }));
    expect(await res.json()).toEqual({ url: "https://mp.test/pagar", codigo: ID });
    const cobro = JSON.parse((f.mock.calls[0][1] as RequestInit).body as string);
    expect(cobro.items[0]).toMatchObject({ unit_price: 90000, currency_id: "ARS", quantity: 1 });
    expect(cobro.external_reference).toBe(ID);
    expect(cobro.back_urls.success).toBe(`https://app.test/pago/${ID}/listo`);
  });

  it("frena otra web, email malo, demasiados intentos y la falta de clave", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await comprar(pedido({ email: "a@b.com" }, { origin: "https://otra.com" }))).status).toBe(403);
    expect((await comprar(pedido({ email: "mal" }))).status).toBe(400);
    base(fila, { data: "ip", error: null });
    expect((await comprar(pedido({ email: "a@b.com" }))).status).toBe(429);
    base(fila, { data: null, error: { message: "caída" } });
    expect((await comprar(pedido({ email: "a@b.com" }))).status).toBe(503);
    vi.stubEnv("MERCADOPAGO_ACCESS_TOKEN", "");
    expect((await comprar(pedido({ email: "a@b.com" }))).status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });

  it("si Mercado Pago falla, la clave no aparece en la respuesta", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    const res = await comprar(pedido({ email: "a@b.com" }));
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("clave-mp");
  });

  it("con la venta cerrada solo compra el equipo con sesión", async () => {
    const f = vi.fn<(...a: unknown[]) => Promise<Response>>(async () => Response.json({ init_point: "https://mp.test/pagar" }));
    vi.stubGlobal("fetch", f);
    base(fila, undefined, { app_settings: { data: { value: "cerrado" } } });
    expect((await comprar(pedido({ email: "a@b.com" }))).status).toBe(403);
    // Sin la fila (o sin la tabla) también está cerrado.
    base(fila, undefined, { app_settings: { data: null } });
    expect((await comprar(pedido({ email: "a@b.com" }))).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
    estado.equipo.mockReset().mockResolvedValue({ email: "x@qualita.studio" });
    expect((await comprar(pedido({ email: "a@b.com" }))).status).toBe(201);
  });

  it("la compra de prueba cobra $10 solo al equipo con sesión", async () => {
    const f = vi.fn<(...a: unknown[]) => Promise<Response>>(async () => Response.json({ init_point: "https://mp.test/pagar" }));
    vi.stubGlobal("fetch", f);
    // "si" prende la compra de prueba (y no abre la venta).
    // La fila que devuelve la base es la que se insertó: por $10.
    base({ ...fila, monto: 10 }, undefined, { app_settings: { data: { value: "si" } } });
    expect((await comprar(pedido({ email: "a@b.com" }))).status).toBe(403);
    estado.equipo.mockReset().mockResolvedValue({ email: "x@qualita.studio" });
    expect((await comprar(pedido({ email: "a@b.com", monto: 1 }))).status).toBe(201);
    const insertado = estado.cliente!.llamadas.find((l) => l.tabla === "pagos" && l.metodo === "insert")!.args[0];
    expect(insertado).toMatchObject({ monto: 10 });
    expect(JSON.parse((f.mock.calls[0][1] as RequestInit).body as string).items[0].unit_price).toBe(10);
  });

  it("el equipo paga el precio normal si la compra de prueba está apagada", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ init_point: "https://mp.test/pagar" })));
    estado.equipo.mockReset().mockResolvedValue({ email: "x@qualita.studio" });
    base(fila, undefined, { app_settings: { data: { value: "abierto" } } });
    await comprar(pedido({ email: "a@b.com" }));
    expect(estado.cliente!.llamadas.find((l) => l.tabla === "pagos" && l.metodo === "insert")!.args[0]).toMatchObject({ monto: 90000 });
  });

  it("la cuenta cargada en la consola manda sobre la de las variables", async () => {
    const f = vi.fn<(...a: unknown[]) => Promise<Response>>(async () => Response.json({ init_point: "https://mp.test/pagar" }));
    vi.stubGlobal("fetch", f);
    const valor = cifrar(JSON.stringify({ accessToken: "APP_USR-de-la-consola", webhookSecret: "firma-consola" }));
    base(fila, undefined, { secretos: { data: { valor, detalle: null, updated_by: null, updated_at: null } } });
    await comprar(pedido({ email: "a@b.com" }));
    expect((f.mock.calls[0][1] as RequestInit).headers).toMatchObject({ authorization: "Bearer APP_USR-de-la-consola" });
    // Guardada con otra clave de Supabase: no se puede leer y se vuelve a las variables.
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "otra-service-role");
    f.mockClear();
    await comprar(pedido({ email: "a@b.com" }));
    expect((f.mock.calls[0][1] as RequestInit).headers).toMatchObject({ authorization: "Bearer clave-mp" });
  });

  it("la IP viaja como huella, igual para toda la red IPv6", () => {
    const a = huellaDe("2800:810:1:2::1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(huellaDe("2800:0810:1:2:ffff:1:2:3")).toBe(a);
    expect(huellaDe("2800:810:1:3::1")).not.toBe(a);
  });
});

describe("las dos pestañas", () => {
  const params = Promise.resolve({ codigo: ID });
  const espera = async () => (await import("@/app/(cliente)/pago/[codigo]/page")).default({ params, searchParams: Promise.resolve({}) });
  const vuelta = async () => (await import("@/app/(cliente)/pago/[codigo]/listo/page")).default({ params, searchParams: Promise.resolve({}) });
  const conIntento = (status: string) =>
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ results: [{ ...mp, status }] })));

  it("acreditado: la de la web pasa al formulario y la de Mercado Pago no", async () => {
    base({ ...fila, estado: "pagado" });
    await expect(espera()).rejects.toMatchObject({ digest: expect.stringContaining(`/diagnostico?c=${ID}`) });
    await expect(vuelta()).resolves.toBeTruthy();
  });

  it("sin acreditar, la de la web sigue esperando, también si lo rechazaron", async () => {
    for (const status of ["pending", "rejected"]) {
      conIntento(status);
      await expect(espera()).resolves.toBeTruthy();
    }
    expect(acreditado()).toBe(false);
  });
});
