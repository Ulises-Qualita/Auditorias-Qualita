"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { PRECIO_TEXTO } from "@/lib/pagos/precio";
import { Barra } from "./Barra";
import m from "./marca.module.css";

/** Lo que rodea a cada página del cliente. El informe (/d/…) conserva su barra
 *  clara de siempre; la landing trae la suya, porque su botón depende de si la
 *  venta está abierta; el resto es la compra. */
export function Shell({ className, children }: { className: string; children: ReactNode }) {
  const ruta = usePathname();

  if (ruta.startsWith("/d/")) {
    return (
      <div className={`${className} shell-cliente flex min-h-full flex-1 flex-col`}>
        <header className="sticky top-0 z-50 border-b border-linea bg-white/85 backdrop-blur-md">
          <div className="barra-cliente mx-auto flex h-16 w-full max-w-[940px] items-center justify-between px-[clamp(18px,5vw,32px)]">
            <Link href="/" className="flex items-center">
              <Image src="/Logo-nuevo.png" alt="Qualita Studio" width={1140} height={299} priority className="h-7 w-auto" />
            </Link>
            <span className="hidden text-[0.8rem] font-medium text-tinta sm:block">Auditoría digital</span>
          </div>
        </header>
        <main className="flex flex-1 flex-col">{children}</main>
      </div>
    );
  }

  return (
    <div className={`${className} ${m.oscuro} flex min-h-full flex-1 flex-col`}>
      {ruta !== "/" && (
        <Barra inicio="/">
          <span className={m.precioBarra}>
            <span className={m.soloAncho}>Auditoría digital ·</span>
            <strong>{PRECIO_TEXTO}</strong>
          </span>
        </Barra>
      )}
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}
