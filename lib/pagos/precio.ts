/** Lo que sale una auditoría, en pesos. Pago único. */
export const PRECIO_ARS = 90_000;

export const textoPrecio = (monto: number) => `$${monto.toLocaleString("es-AR")}`;

export const PRECIO_TEXTO = textoPrecio(PRECIO_ARS);

/** Compra de prueba: un pago real por casi nada, solo para el equipo y solo
 *  con el ajuste prendido en /app/lanzamiento. Habilita una auditoría real. */
export const PRECIO_PRUEBA_ARS = 10;
