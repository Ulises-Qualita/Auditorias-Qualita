import type { Metadata } from "next";
import { Suspense } from "react";

import { gastoGlobal } from "@/lib/consola/costos";
import { GastoApi } from "../_components/Costos";
import { CabeceraPagina } from "../_components/ui";
import { ConsumoApis } from "../_components/ConsumoApis";

export const metadata: Metadata = {
  title: "Consumo de APIs — Consola Qualita",
  robots: { index: false, follow: false },
};

export default async function ConsumoPage() {
  const gasto = await gastoGlobal();
  return (
    <>
      <CabeceraPagina
        titulo="Consumo de APIs"
        desc="Lo gastado en Claude y lo usado y lo que queda este mes en los proveedores de datos de las auditorías."
      />
      <div className="mb-5">
        <GastoApi gasto={gasto} />
      </div>
      <Suspense fallback={<p className="text-[0.85rem] text-tinta">Consultando a los proveedores…</p>}>
        <ConsumoApis />
      </Suspense>
    </>
  );
}
