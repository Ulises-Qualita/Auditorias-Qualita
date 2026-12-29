"use server";

import { revalidatePath } from "next/cache";

import { CLAVE_MODELO } from "@/lib/analysis/modelo";
import { esModeloDisponible } from "@/lib/analysis/modelos";
import { exigirEquipo } from "@/lib/consola/sesion";
import { borrarCredencialesMP, credencialesMP, guardarCredencialesMP, type CuentaMP } from "@/lib/pagos/credenciales";
import { ErrorMercadoPago, verificarCuenta } from "@/lib/pagos/mercadopago";

/** Escrituras de Configuración. Mismas reglas que las actions del detalle:
 *  sesión revalidada acá, cliente de sesión (RLS activa) e input validado. */

export type Resultado = { ok: true } | { ok: false; error: string };

export async function guardarModelo(modelo: unknown): Promise<Resultado> {
  // Solo ids de la lista: lo que llega del browser no es confiable, y un id
  // inventado haría fallar todas las auditorías siguientes contra la API.
  if (typeof modelo !== "string" || !esModeloDisponible(modelo)) {
    return { ok: false, error: "Modelo inválido." };
  }

  const { supabase, email } = await exigirEquipo();

  const { data, error } = await supabase
    .from("app_settings")
    .upsert({
      key: CLAVE_MODELO,
      value: modelo,
      updated_by: email,
      updated_at: new Date().toISOString(),
    })
    .select("key")
    .maybeSingle();

  if (error) {
    const faltaTabla = error.code === "PGRST205" || error.code === "42P01";
    return {
      ok: false,
      error: faltaTabla
        ? "Falta crear la tabla: correr docs/configuracion.sql en Supabase."
        : error.message,
    };
  }
  if (!data) {
    return { ok: false, error: "No se pudo guardar. ¿Está aplicado docs/configuracion.sql?" };
  }

  revalidatePath("/app/configuracion");
  return { ok: true };
}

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
  revalidatePath("/app/configuracion");
  revalidatePath("/app/lanzamiento");
  return { ok: true, cuenta: [cuenta.nickname, cuenta.email].filter(Boolean).join(" · ") || String(cuenta.id) };
}

export async function quitarCuentaMP(): Promise<Resultado> {
  await exigirEquipo();
  const error = await borrarCredencialesMP();
  if (error) return { ok: false, error };
  revalidatePath("/app/configuracion");
  revalidatePath("/app/lanzamiento");
  return { ok: true };
}
