import type { Metadata } from "next";

import { EsperaDePrueba } from "./EsperaDePrueba";

export const metadata: Metadata = {
  title: "Espera de prueba — Qualita Studio",
  robots: { index: false, follow: false },
};

/** La espera con un análisis simulado, para verla sin gastar una auditoría.
 *  Un segmento fijo gana sobre /analizando/[id]. No lee ni escribe nada y
 *  termina en el informe de ejemplo. */
export default function EsperaDePruebaPage() {
  return <EsperaDePrueba />;
}
