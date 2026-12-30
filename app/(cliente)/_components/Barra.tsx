"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import m from "./marca.module.css";

const SECCIONES = [
  ["/#ejemplo", "Una auditoría real"],
  ["/#como-funciona", "Cómo funciona"],
  ["/#precio", "Precio"],
  ["/#preguntas", "Preguntas frecuentes"],
] as const;

/** La barra flotante de la landing y de la compra. A la derecha va lo que
 *  corresponda a cada una: el botón o el precio. */
export function Barra({ inicio, className = "", children }: { inicio: string; className?: string; children: ReactNode }) {
  return (
    <div className={m.barra}>
      <header className={`${m.barraCaja} ${className}`}>
        <div className={m.barraIzq}>
          <Menu />
          <Link href={inicio} className={m.logo}>
            <Image src="/landing/logo.png" alt="Qualita Studio" width={587} height={155} sizes="140px" loading="eager" />
            <span aria-hidden="true" className={m.logoRaya} />
            <span className={m.logoPais}>Argentina</span>
          </Link>
        </div>
        {children}
      </header>
    </div>
  );
}

function Menu() {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const afuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("pointerdown", afuera);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", afuera);
      document.removeEventListener("keydown", escape);
    };
  }, [abierto]);

  return (
    <div ref={caja}>
      <button
        type="button"
        aria-label={abierto ? "Cerrar menú" : "Abrir menú"}
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
        className={m.menuBoton}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d={abierto ? "M5 5l14 14M19 5L5 19" : "M3 6h18M3 12h18M3 18h18"} />
        </svg>
      </button>
      {abierto && (
        <nav className={m.menu} aria-label="Secciones">
          {SECCIONES.map(([href, texto]) => (
            <Link key={href} href={href} onClick={() => setAbierto(false)}>
              {texto}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
