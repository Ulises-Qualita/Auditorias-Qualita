import { expect, it } from "vitest";

import { completarCaptacion } from "@/lib/analysis/completar";

it("los ids que genera Wix no llegan al informe como nombre de un campo", () => {
  const campos = [
    "nombre (text)",
    "collection_comp-lw7tvzb7 (select)",
    "textarea_comp-k9n0belx1 (textarea)",
    "tipo-consulta (select)",
  ];
  const r = completarCaptacion({ competidor: null } as never, [
    { para: "competidor", ok: true, dominio: "rival.com", url: "https://rival.com/", contacto: { campos } } as never,
  ], ["https://www.rival.com/"]);
  expect(r?.competidor?.campos.map((c) => c.texto)).toEqual(["Nombre", "Lista de opciones", "Mensaje", "Tipo consulta"]);
});

it("un competidor leído y descartado no aparece como comparación", () => {
  const lectura = (dominio: string, campo: string) =>
    ({ para: "competidor", ok: true, dominio, url: `https://${dominio}/`, contacto: { campos: [campo] } }) as never;
  const lecturas = [lectura("descartado.com", "sede (text)"), lectura("rival.com", "nombre (text)")];
  expect(completarCaptacion({ competidor: null } as never, lecturas, ["https://rival.com"])?.competidor?.etiqueta).toMatch(/^rival\.com/);
  expect(completarCaptacion({ competidor: null } as never, lecturas, [])?.competidor).toBeNull();
});
