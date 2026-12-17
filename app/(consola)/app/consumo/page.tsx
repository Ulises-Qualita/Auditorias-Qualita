import type { Metadata } from "next";
import { Suspense } from "react";

import { CabeceraPagina } from "../_components/ui";
import { ConsumoApis } from "../_components/ConsumoApis";

export const metadata: Metadata = {
  title: "Consumo de APIs — Consola Qualita",
  robots: { index: false, follow: false },
};

export default function ConsumoPage() {
  return (
    <>
      <CabeceraPagina
        titulo="Consumo de APIs"
        desc="Lo usado y lo que queda este mes en los proveedores de datos de las auditorías."
      />
      <Suspense fallback={<p className="text-[0.85rem] text-tinta">Consultando a los proveedores…</p>}>
        <ConsumoApis />
      </Suspense>
    </>
  );
}
