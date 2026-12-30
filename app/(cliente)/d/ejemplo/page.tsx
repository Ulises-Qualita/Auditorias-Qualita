import type { Metadata } from "next";

import { informeDeEjemplo } from "@/lib/diagnostico/ejemplo";
import { extraerHechos } from "@/lib/diagnostico/hechos";
import { parseResults } from "@/lib/diagnostico/results";
import { PantallaSinInforme } from "../../_components/PantallaSinInforme";
import { Informe } from "../[token]/InformeDeck";

/** Informe de una empresa ficticia: el destino del link del mail de prueba
 *  (consola → Prueba de mails). Un segmento fijo gana sobre /d/[token], así
 *  que "ejemplo" nunca se busca como token. No lee la base. */

export const metadata: Metadata = {
  title: "Auditoría digital de ejemplo — Qualita Studio",
  description: "Qué está funcionando, qué no y qué conviene arreglar primero.",
  robots: { index: false, follow: false },
};

export default function InformeEjemploPage() {
  const { informe } = informeDeEjemplo();
  const results = parseResults(informe.results);
  if (!results) return <PantallaSinInforme />;

  return <Informe informe={informe} results={results} hechos={extraerHechos(informe.results)} />;
}
