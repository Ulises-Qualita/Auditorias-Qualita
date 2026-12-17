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
  ]);
  expect(r?.competidor?.campos.map((c) => c.texto)).toEqual(["Nombre", "Lista de opciones", "Mensaje", "Tipo consulta"]);
});
