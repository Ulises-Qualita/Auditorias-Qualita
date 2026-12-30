import type { Metadata } from "next";
import localFont from "next/font/local";
import { SITIO } from "@/lib/sitio";
import "./globals.css";

// Las fuentes van en el repo (app/fonts, de Google Fonts, licencia OFL) y no
// con next/font/google: en Vercel, Turbopack no pudo leer lo que Google le
// devolvía ("next/font/google queries have exactly one entry") y el build se
// caía. Son las variables del subset latin, el mismo que se pedía antes.

// Unbounded: solo títulos, números grandes y destacados.
const unbounded = localFont({
  src: "./fonts/unbounded.woff2",
  variable: "--font-unbounded",
  weight: "200 900",
  display: "swap",
});

// DM Sans: todo el cuerpo, labels, tablas y botones.
const dmSans = localFont({
  src: "./fonts/dm-sans.woff2",
  variable: "--font-dm-sans",
  weight: "100 1000",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  title: "Auditoría digital — Qualita Studio",
  description:
    "Cómo te encuentran en Google, si tu publicidad trabaja para vos, qué comunica tu Instagram y qué hace tu competencia.",
  // El título y la descripción al compartir salen de los de cada página; la
  // imagen, de opengraph-image.jpg (los informes tienen la suya en /d).
  openGraph: { type: "website", siteName: "Qualita Studio", locale: "es_AR" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-AR"
      data-scroll-behavior="smooth"
      className={`${unbounded.variable} ${dmSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
