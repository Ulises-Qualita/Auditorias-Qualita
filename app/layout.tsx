import type { Metadata } from "next";
import localFont from "next/font/local";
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
  title: "Autodiagnóstico Digital — Qualita Studio",
  description:
    "¿Dónde se te escapan las consultas? Un diagnóstico gratuito de tu sitio, hecho sobre información pública verificable.",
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
