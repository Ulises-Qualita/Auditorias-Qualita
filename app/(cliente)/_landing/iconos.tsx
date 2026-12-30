import type { ReactNode } from "react";

/** Los íconos de trazo del diseño. */
export function Trazo({ tam = 18, ancho = 1.6, color = "currentColor", children }: { tam?: number; ancho?: number; color?: string; children: ReactNode }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={ancho} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const FlechaDerecha = () => <Trazo tam={22}><path d="M5 12h14M13 6l6 6-6 6" /></Trazo>;

export const Tilde = ({ color = "#fff" }: { color?: string }) => (
  <Trazo tam={12} ancho={3} color={color}><path d="M5 12l5 5 9-10" /></Trazo>
);

export const Cruz = () => <Trazo tam={10} ancho={3} color="#F07D7C"><path d="M6 6l12 12M18 6L6 18" /></Trazo>;

export const IconoConsulta = ({ tam = 18 }: { tam?: number }) => (
  <Trazo tam={tam}>
    <path d="M4 5.5h16v10H9l-5 4z" />
    <path d="M8 9.5h8M8 12.5h5" />
  </Trazo>
);

export const Candado = () => (
  <Trazo tam={16}>
    <rect x="4" y="10" width="16" height="11" rx="2" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
  </Trazo>
);
