import localFont from "next/font/local";

import { Shell } from "./_components/Shell";

// Lexend: los títulos de la landing y de la compra (docs/Diseño). El informe
// no la usa. Como las otras, va en el repo (licencia OFL, subset latin).
const lexend = localFont({
  src: "../fonts/lexend.woff2",
  variable: "--font-lexend",
  weight: "100 900",
  display: "swap",
});

/** Shell de la vista empresa: barra de marca + contenido.
 *  El route group `(cliente)` no agrega segmento a la URL. */
export default function ClienteLayout({ children }: LayoutProps<"/">) {
  return <Shell className={lexend.variable}>{children}</Shell>;
}
