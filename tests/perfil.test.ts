import { expect, it } from "vitest";

import { buildUserMessage } from "@/lib/analysis/prompt";
import { ubicacionDeBusqueda } from "@/lib/analysis/websearch";
import { leerPerfil } from "@/lib/diagnostico/perfil";

const empresa = { name: "Acme", website: "https://acme.com", industry: "Servicio", province: null, competidores: [] };

it("Claude recibe lo declarado con la regla de no publicar montos, y nunca los datos de la persona", () => {
  const perfil = leerPerfil({ zona: "CABA", facturacion: "$20M a $50M", inversion: "Nada", whatsapp: "351", rol: "x", red: " " });
  expect(perfil).toEqual({ zona: "CABA", facturacion: "$20M a $50M", inversion: "Nada" });
  const mensaje = buildUserMessage({ ...empresa, perfil }, {} as never);
  expect(mensaje).toContain("$20M a $50M");
  expect(mensaje).toContain("NUNCA escribas en el informe la facturación");
});

it("si prefirió no decir la facturación, no llega; sin perfil el mensaje queda como antes", () => {
  const callado = buildUserMessage({ ...empresa, perfil: { zona: "CABA", facturacion: "Prefiero no decirlo" } }, {} as never);
  expect(callado).not.toContain("Prefiero no decirlo");
  expect(buildUserMessage(empresa, {} as never)).not.toContain("declarado");
});

it("la provincia de Buenos Aires no se busca como la ciudad", () => {
  expect(ubicacionDeBusqueda("Provincia de Buenos Aires")).toMatchObject({ region: "Buenos Aires" });
  expect(ubicacionDeBusqueda("Provincia de Buenos Aires")).not.toHaveProperty("city");
  expect(ubicacionDeBusqueda("Córdoba").city).toBe("Córdoba");
});
