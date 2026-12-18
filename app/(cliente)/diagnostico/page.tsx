import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { pagoPorCodigo } from "@/lib/pagos/pagos";
import { createAdminClient } from "@/lib/supabase/admin";
import { PantallaSinInforme } from "../_components/PantallaSinInforme";
import FormDiagnostico from "./FormDiagnostico";

export const metadata: Metadata = {
  title: "Los datos de tu empresa — Qualita Studio",
  robots: { index: false, follow: false },
};

/** El formulario se abre solo con un pago acreditado y sin usar. */
export default async function DiagnosticoPage({ searchParams }: PageProps<"/diagnostico">) {
  const { c } = await searchParams;
  // Recorrido de prueba: el mismo formulario, sin pago ni auditoría.
  if (c === "ejemplo") return <FormDiagnostico codigo="" email="prueba@ejemplo.com" prueba />;

  const pago = typeof c === "string" ? await pagoPorCodigo(c) : null;

  if (!pago || pago.estado === "devuelto") redirect("/pagar");
  if (pago.estado === "pendiente") redirect(`/pago/${pago.codigo}`);
  if (pago.usado_en) {
    // Ya completó los datos: lo llevamos a su auditoría.
    if (pago.diagnostic_id) {
      const { data } = await createAdminClient()
        .from("share_tokens")
        .select("token")
        .eq("diagnostic_id", pago.diagnostic_id)
        .maybeSingle();
      redirect(`/analizando/${pago.diagnostic_id}${data?.token ? `?t=${data.token}` : ""}`);
    }
    return (
      <PantallaSinInforme titulo="Este link ya se usó">
        Cada pago sirve para una auditoría. Si no te llegó el informe, escribinos y lo buscamos.
      </PantallaSinInforme>
    );
  }

  return <FormDiagnostico codigo={pago.codigo} email={pago.email} />;
}
