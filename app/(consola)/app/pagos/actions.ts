"use server";

import { revalidatePath } from "next/cache";

import { guardarAjuste, type Resultado } from "@/lib/consola/ajustes";
import { exigirEquipo } from "@/lib/consola/sesion";
import { CLAVE_PRUEBA } from "@/lib/lanzamiento/estado";
import { borrarCredencialesMP, credencialesMP, guardarCredencialesMP, type CuentaMP } from "@/lib/pagos/credenciales";
import { ErrorMercadoPago, verificarCuenta } from "@/lib/pagos/mercadopago";

/** Escrituras de Pagos. Mismas reglas que el resto de la consola: sesión
 *  revalidada acá e input validado. Las claves de Mercado Pago van por el
 *  cliente admin a la tabla `secretos`, que nadie con sesión puede leer. */

const RUTAS = ["/app/pagos", "/app/lanzamiento"];

/** La cuenta de Mercado Pago que cobra. Antes de guardar se le pregunta a
 *  Mercado Pago de quién es la clave: una clave que no anda no se guarda. Las
 *  claves no vuelven nunca al browser; la respuesta dice solo de quién es. */
export async function guardarCuentaMP(entrada: unknown): Promise<Resultado & { cuenta?: string }> {
  const datos = (entrada ?? {}) as { accessToken?: unknown; webhookSecret?: unknown };
  const token = typeof datos.accessToken === "string" ? datos.accessToken.trim() : "";
  const secreto = typeof datos.webhookSecret === "string" ? datos.webhookSecret.trim() : "";
  if (!/^(APP_USR|TEST)-[A-Za-z0-9_-]{20,300}$/.test(token)) {
    return { ok: false, error: "El Access Token empieza con APP_USR- (producción) o TEST- (prueba)." };
  }
  if (secreto && !/^[A-Za-z0-9_-]{16,200}$/.test(secreto)) {
    return { ok: false, error: "La clave secreta de los avisos no tiene el formato esperado." };
  }

  const { email } = await exigirEquipo();
  const actual = await credencialesMP();
  // Si no se escribe una clave de avisos nueva, se conserva la que ya estaba.
  const webhookSecret = secreto || (actual.origen === "consola" ? actual.webhookSecret : null);

  let cuenta: CuentaMP;
  try {
    cuenta = await verificarCuenta(token);
  } catch (e) {
    const rechazada = e instanceof ErrorMercadoPago && (e.status === 401 || e.status === 403);
    return {
      ok: false,
      error: rechazada ? "Mercado Pago rechazó ese Access Token." : "Mercado Pago no contestó. Probá de nuevo en un momento.",
    };
  }
  if (cuenta.site_id && cuenta.site_id !== "MLA") {
    return { ok: false, error: "Esa cuenta no es de Mercado Pago Argentina: el cobro es en pesos." };
  }

  const error = await guardarCredencialesMP({ accessToken: token, webhookSecret }, cuenta, email);
  if (error) return { ok: false, error };
  for (const ruta of RUTAS) revalidatePath(ruta);
  return { ok: true, cuenta: [cuenta.nickname, cuenta.email].filter(Boolean).join(" · ") || String(cuenta.id) };
}

export async function quitarCuentaMP(): Promise<Resultado> {
  await exigirEquipo();
  const error = await borrarCredencialesMP();
  if (error) return { ok: false, error };
  for (const ruta of RUTAS) revalidatePath(ruta);
  return { ok: true };
}

/** La compra de prueba del equipo (precio en lib/pagos/precio.ts). */
export async function cambiarPrueba(activar: unknown): Promise<Resultado> {
  if (typeof activar !== "boolean") return { ok: false, error: "Pedido inválido." };
  return guardarAjuste(CLAVE_PRUEBA, activar ? "si" : "no", [...RUTAS, "/pagar"]);
}
