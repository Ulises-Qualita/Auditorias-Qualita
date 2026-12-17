import { describe, expect, it, vi } from "vitest";

import { dominioDeEnvio, registrosDelDominio } from "@/lib/email/registros";

/** DNS falso: "TXT host" → valores. Lo que no está, no existe. */
const dns = (zona: Record<string, string[]>, caido = false) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (caido) throw new Error("red");
      const q = new URL(url).searchParams;
      const valores = zona[`${q.get("type")} ${q.get("name")}`];
      const type = q.get("type") === "MX" ? 15 : 16;
      return Response.json({ Status: valores ? 0 : 3, Answer: valores?.map((data) => ({ type, data })) });
    }),
  );
const COMPLETA = {
  "TXT resend._domainkey.acme.com": ["p=MIGf"],
  "TXT send.acme.com": ['"v=spf1 include:x " "~all"'],
  "MX send.acme.com": ["10 feedback.x."],
  "TXT _dmarc.acme.com": ["v=DMARC1; p=quarantine; rua=mailto:d@acme.com"],
};
const estados = async (dominio = "acme.com") => (await registrosDelDominio(dominio)).map((r) => r.estado);
const dmarc = async (valores: string[]) => {
  dns({ ...COMPLETA, "TXT _dmarc.acme.com": valores });
  return (await registrosDelDominio("acme.com"))[3];
};

describe("registrosDelDominio", () => {
  it("con todo publicado no pide nada", async () => {
    dns(COMPLETA);
    expect(await estados()).toEqual(["ok", "ok", "ok", "ok"]);
  });

  it("marca lo que falta y solo sugiere el valor que no depende de Resend", async () => {
    dns({});
    const lista = await registrosDelDominio("acme.com");
    expect(lista.map((r) => r.estado)).toEqual(["falta", "falta", "falta", "falta"]);
    expect(lista.map((r) => r.sugerido)).toEqual([null, null, null, "v=DMARC1; p=none; rua=mailto:dmarc@acme.com"]);
  });

  it("si el DNS no responde no dice que falta", async () => {
    dns({}, true);
    expect(await estados()).toEqual(Array(4).fill("sin_respuesta"));
  });

  it("DMARC en p=none: pide reportes y después la política", async () => {
    expect(await dmarc(["v=DMARC1; p=none;"])).toMatchObject({
      estado: "mejorar",
      sugerido: "v=DMARC1; p=none; rua=mailto:dmarc@acme.com",
    });
    expect((await dmarc(["v=DMARC1; p=none; rua=mailto:d@acme.com"])).accion).toContain("p=quarantine");
    expect((await dmarc(["v=DMARC1; p=none", "v=DMARC1; p=reject"])).accion).toContain("uno solo");
  });

  it("un subdominio hereda el DMARC del dominio de arriba", async () => {
    dns(COMPLETA);
    expect((await registrosDelDominio("avisos.acme.com"))[3]).toMatchObject({ estado: "ok", host: "_dmarc.acme.com" });
  });

  it("saca el dominio del remitente", () => {
    expect(dominioDeEnvio("Equipo <hola@Acme.com.ar>")).toBe("acme.com.ar");
    expect(dominioDeEnvio("")).toBeNull();
  });
});
