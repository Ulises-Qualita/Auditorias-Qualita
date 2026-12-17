import "server-only";

/** El cupo que queda en los proveedores de datos (anuncios y ficha de Google),
 *  para avisar en el panel cuando se termina y mostrarlo en /app/consumo. Se le pregunta a cada proveedor:
 *  estas consultas de cuenta no gastan cupo.
 *
 *  Nunca tira ni loguea el error: la clave de SerpApi va en la URL y podría
 *  terminar en el log. De la respuesta se guardan solo los números, porque la
 *  de SerpApi trae también la clave y el mail de la cuenta. */

export type Proveedor = "SerpApi" | "Apify";

export type AvisoProveedor = {
  proveedor: Proveedor;
  nivel: "agotado" | "poco" | "clave";
  titulo: string;
  detalle: string;
};

export type Cupo = {
  unidad: "busquedas" | "usd";
  usado: number;
  queda: number;
  total: number;
  /** "17/1", o null si el proveedor no lo dijo. */
  renueva: string | null;
};

/** "clave" = la rechazó; "sin_clave" = no está cargada en el servidor;
 *  null = no se pudo saber. */
export type Lectura = Cupo | "clave" | "sin_clave" | null;

export type Consumo = { consultado: Date; lecturas: Record<Proveedor, Lectura> };

/** Desde qué proporción del cupo se avisa que queda poco. */
const POCO = 0.1;
const TIMEOUT_MS = 4_000;
const VIGENCIA_MS = 5 * 60_000;
/** Si uno no contestó, se vuelve a probar pronto. */
const VIGENCIA_FALLA_MS = 30_000;

/** En memoria y no en el caché de fetch de Next, que escribe la respuesta
 *  entera en disco. */
let cache: { hasta: number; consumo: Consumo } | null = null;

const QUE_FALTA = {
  SerpApi: "Sin cupo, los anuncios de Google y la ficha quedan “a validar” en las auditorías nuevas.",
  Apify: "Sin cupo, los anuncios de Meta quedan “a validar” en las auditorías nuevas.",
};

export async function consumoDeProveedores(): Promise<Consumo> {
  if (cache && cache.hasta > Date.now()) return cache.consumo;

  const [serpapi, apify] = await Promise.all([cupoSerpapi(), cupoApify()]);
  const consumo: Consumo = { consultado: new Date(), lecturas: { SerpApi: serpapi, Apify: apify } };
  const fallo = serpapi === null || apify === null;
  cache = { hasta: Date.now() + (fallo ? VIGENCIA_FALLA_MS : VIGENCIA_MS), consumo };
  return consumo;
}

export async function avisosDeProveedores(): Promise<AvisoProveedor[]> {
  const { lecturas } = await consumoDeProveedores();
  return [aviso("SerpApi", lecturas.SerpApi), aviso("Apify", lecturas.Apify)].filter(
    (a): a is AvisoProveedor => a !== null,
  );
}

export const quedaPoco = ({ queda, total }: Cupo) => queda <= total * POCO;

/** Una cantidad en la unidad del proveedor: "224" o "USD 4,40". */
export const cantidad = (unidad: Cupo["unidad"], valor: number) =>
  unidad === "usd" ? `USD ${decimales(valor)}` : valor.toLocaleString("es-AR");

const decimales = (valor: number) => valor.toFixed(2).replace(".", ",");

/** null = hay cupo, no hay clave o no se pudo saber: no se avisa algo que no se comprobó. */
export function aviso(proveedor: Proveedor, lectura: Lectura): AvisoProveedor | null {
  if (lectura === null || lectura === "sin_clave") return null;
  if (lectura === "clave") {
    return {
      proveedor,
      nivel: "clave",
      titulo: `${proveedor} rechazó la clave.`,
      detalle: "Revisá la clave en las variables de entorno del servidor.",
    };
  }
  if (!quedaPoco(lectura)) return null;
  const agotado = lectura.queda <= 0;
  return {
    proveedor,
    nivel: agotado ? "agotado" : "poco",
    titulo: agotado ? `Se terminó el cupo gratis de ${proveedor}.` : `Queda poco cupo de ${proveedor}.`,
    detalle: `${resumen(lectura)} ${QUE_FALTA[proveedor]}`,
  };
}

function resumen({ unidad, usado, queda, total, renueva }: Cupo): string {
  const uso =
    unidad === "usd"
      ? `Se usaron USD ${decimales(usado)} de ${decimales(total)} del mes.`
      : `Quedan ${queda} de ${total} búsquedas del mes.`;
  return renueva ? `${uso} Se renueva el ${renueva}.` : uso;
}

async function cupoSerpapi(): Promise<Lectura> {
  const clave = process.env.SERPAPI_API_KEY;
  if (!clave) return "sin_clave";
  const datos = await pedir(`https://serpapi.com/account.json?api_key=${encodeURIComponent(clave)}`);
  if (datos === "clave" || datos === null) return datos;
  const queda = datos.total_searches_left;
  const total = datos.searches_per_month;
  if (typeof queda !== "number" || typeof total !== "number") return null;
  const usado = datos.this_month_usage;
  const renueva = datos.plan_renewal_date;
  return {
    unidad: "busquedas",
    usado: typeof usado === "number" ? usado : Math.max(0, total - queda),
    queda: Math.max(0, queda),
    total,
    // Viene sin hora: al mediodía de Argentina para que no caiga un día antes.
    renueva: typeof renueva === "string" ? diaYMes(`${renueva}T12:00:00-03:00`) : null,
  };
}

async function cupoApify(): Promise<Lectura> {
  const token = process.env.APIFY_TOKEN;
  if (!token) return "sin_clave";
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
  return {
    unidad: "usd",
    usado,
    queda: Math.max(0, total - usado),
    total,
    renueva: monthlyUsageCycle?.endAt ? diaYMes(monthlyUsageCycle.endAt) : null,
  };
}

function diaYMes(iso: string): string | null {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return null;
  return fecha.toLocaleDateString("es-AR", { day: "numeric", month: "numeric", timeZone: "America/Argentina/Buenos_Aires" });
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
