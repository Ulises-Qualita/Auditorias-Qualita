/** Lo que sale una auditoría, en pesos. Pago único. */
export const PRECIO_ARS = 90_000;

/** El precio tachado y las cuotas que muestran la landing y /pagar. Son solo
 *  texto: las cuotas las ofrece Mercado Pago según cómo esté la cuenta que
 *  cobra. A confirmar antes de abrir (ítem "precio" de /app/lanzamiento). En
 *  null no se muestran. */
export const PRECIO_ANTERIOR_ARS: number | null = 150_000;
export const CUOTAS_SIN_INTERES: number | null = 3;

export const textoPrecio = (monto: number) => `$${monto.toLocaleString("es-AR")}`;

export const PRECIO_TEXTO = textoPrecio(PRECIO_ARS);
export const PRECIO_ANTERIOR_TEXTO = PRECIO_ANTERIOR_ARS ? textoPrecio(PRECIO_ANTERIOR_ARS) : null;
export const CUOTAS_TEXTO = CUOTAS_SIN_INTERES
  ? `${CUOTAS_SIN_INTERES} cuotas sin interés de ${textoPrecio(PRECIO_ARS / CUOTAS_SIN_INTERES)}`
  : null;

/** Compra de prueba: un pago real por casi nada, solo para el equipo y solo
 *  con el ajuste prendido en /app/pagos. Habilita una auditoría real. */
export const PRECIO_PRUEBA_ARS = 10;
