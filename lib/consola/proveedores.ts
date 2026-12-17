import "server-only";

/** El cupo que queda en los proveedores de datos (anuncios y ficha de Google),
 *  para avisar en el panel cuando se termina. Se le pregunta a cada proveedor:
 *  estas consultas de cuenta no gastan cupo.
 *
 *  Nunca tira ni loguea el error: la clave de SerpApi va en la URL y podría
 *  terminar en el log. De la respuesta se guardan solo los números, porque la
 *  de SerpApi trae también la clave y el mail de la cuenta. */

export type AvisoProveedor = {
  proveedor: "SerpApi" | "Apify";
  nivel: "agotado" | "poco" | "clave";
  titulo: string;
  detalle: string;
};

type Cupo = { queda: number; total: number; detalle: string };
type Lectura = Cupo | "clave" | null;

/** Desde qué proporción del cupo se avisa que queda poco. */
const POCO = 0.1;
const TIMEOUT_MS = 4_000;
const VIGENCIA_MS = 5 * 60_000;

/** En memoria y no en el caché de fetch de Next, que escribe la respuesta
 *  entera en disco. */
let cache: { hasta: number; avisos: AvisoProveedor[] } | null = null;

const QUE_FALTA = {
  SerpApi: "Sin cupo, los anuncios de Google y la ficha quedan “a validar” en las auditorías nuevas.",
  Apify: "Sin cupo, los anuncios de Meta quedan “a validar” en las auditorías nuevas.",
};

export async function avisosDeProveedores(): Promise<AvisoProveedor[]> {
  if (cache && cache.hasta > Date.now()) return cache.avisos;

  const [serpapi, apify] = await Promise.all([cupoSerpapi(), cupoApify()]);
  const avisos = [aviso("SerpApi", serpapi), aviso("Apify", apify)].filter((a): a is AvisoProveedor => a !== null);
  cache = { hasta: Date.now() + VIGENCIA_MS, avisos };
  return avisos;
}

/** null = hay cupo, o no se pudo saber: no se avisa algo que no se comprobó. */
export function aviso(proveedor: AvisoProveedor["proveedor"], lectura: Lectura): AvisoProveedor | null {
  if (lectura === null) return null;
  if (lectura === "clave") {
    return {
      proveedor,
      nivel: "clave",
      titulo: `${proveedor} rechazó la clave.`,
      detalle: "Revisá la clave en las variables de entorno del servidor.",
    };
  }
  if (lectura.queda > lectura.total * POCO) return null;
  const agotado = lectura.queda <= 0;
  return {
    proveedor,
    nivel: agotado ? "agotado" : "poco",
    titulo: agotado ? `Se terminó el cupo gratis de ${proveedor}.` : `Queda poco cupo de ${proveedor}.`,
    detalle: `${lectura.detalle} ${QUE_FALTA[proveedor]}`,
  };
}

async function cupoSerpapi(): Promise<Lectura> {
  const clave = process.env.SERPAPI_API_KEY;
  if (!clave) return null;
  const datos = await pedir(`https://serpapi.com/account.json?api_key=${encodeURIComponent(clave)}`);
  if (datos === "clave" || datos === null) return datos;
  const queda = datos.total_searches_left;
  const total = datos.searches_per_month;
  if (typeof queda !== "number" || typeof total !== "number") return null;
  return { queda, total, detalle: `Quedan ${Math.max(0, queda)} de ${total} búsquedas del mes.` };
}

async function cupoApify(): Promise<Lectura> {
  const token = process.env.APIFY_TOKEN;
  if (!token) return null;
  const datos = await pedir("https://api.apify.com/v2/users/me/limits", { Authorization: `Bearer ${token}` });
  if (datos === "clave" || datos === null) return datos;
  const { limits, current, monthlyUsageCycle } = (datos.data ?? {}) as {
    limits?: { maxMonthlyUsageUsd?: number };
    current?: { monthlyUsageUsd?: number };
    monthlyUsageCycle?: { endAt?: string };
  };
  const total = limits?.maxMonthlyUsageUsd;
  const usado = current?.monthlyUsageUsd;
  if (typeof total !== "number" || typeof usado !== "number") return null;
  const fin = monthlyUsageCycle?.endAt ? new Date(monthlyUsageCycle.endAt) : null;
  const renueva =
    fin && !Number.isNaN(fin.getTime())
      ? ` Se renueva el ${fin.toLocaleDateString("es-AR", { day: "numeric", month: "numeric", timeZone: "America/Argentina/Buenos_Aires" })}.`
      : "";
  const usd = (valor: number) => valor.toFixed(2).replace(".", ",");
  return { queda: total - usado, total, detalle: `Se usaron USD ${usd(usado)} de ${usd(total)} del mes.${renueva}` };
}

async function pedir(url: string, headers?: HeadersInit): Promise<Record<string, unknown> | "clave" | null> {
  try {
    const respuesta = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (respuesta.status === 401 || respuesta.status === 403) return "clave";
    if (!respuesta.ok) return null;
    return (await respuesta.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}
