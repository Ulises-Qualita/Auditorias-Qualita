/** La pestaña de Mercado Pago, del lado del browser. El link de pago se guarda
 *  en la sesión de la pestaña para poder abrirlo de nuevo desde la espera, si
 *  el browser bloqueó la pestaña o la persona la cerró. */

const clave = (codigo: string) => `pago-${codigo}`;

export function guardarLinkDePago(codigo: string, url: string): void {
  try {
    sessionStorage.setItem(clave(codigo), url);
  } catch {
    // Sin almacenamiento solo se pierde el botón de volver a abrirla.
  }
}

export function linkDePago(codigo: string): string | null {
  try {
    const url = sessionStorage.getItem(clave(codigo));
    return url?.startsWith("https://") ? url : null;
  } catch {
    return null;
  }
}

/** Hay que llamarla en el mismo clic, antes de cualquier espera: si no, el
 *  browser la toma por una ventana emergente y la bloquea. null = bloqueada. */
export function abrirPestania(): Window | null {
  const pestania = window.open("", "_blank");
  if (!pestania) return null;
  // Que la página de pago no pueda mover la nuestra.
  pestania.opener = null;
  pestania.document.title = "Mercado Pago";
  pestania.document.body.textContent = "Abriendo Mercado Pago…";
  pestania.document.body.style.cssText = "font-family:sans-serif;color:#252851;padding:32px";
  return pestania;
}
