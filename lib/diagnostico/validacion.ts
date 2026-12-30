import {
  CIERRE,
  EQUIPO,
  FACTURACION,
  INVERSION,
  OTRA_PROVINCIA,
  PROVINCIAS,
  ROLES,
  VENDE,
  ZONAS,
} from "./perfil";

/** Validación del formulario del cliente.
 *
 *  Da feedback antes de la request. NO es la fuente de verdad: el endpoint
 *  (`app/api/diagnostics/route.ts`) valida de nuevo con zod y su resultado
 *  manda. Los criterios finos (sitio, red, WhatsApp) son funciones de acá que
 *  el endpoint reusa, para que no se separen.
 *
 *  Opcionales: los competidores y el WhatsApp. El resto es obligatorio;
 *  en la facturación se puede elegir no decirla. */

export type CamposFormulario = {
  name: string;
  website: string;
  /** Instagram: usuario o link al perfil. Se guarda como "@usuario". */
  red: string;
  vende: string;
  zona: string;
  /** Solo cuando la zona es "Otra provincia". */
  provincia: string;
  facturacion: string;
  equipo: string;
  cierre: string;
  inversion: string;
  rol: string;
  contact_name: string;
  contact_email: string;
  /** Opcional. */
  whatsapp: string;
};

export type ErroresFormulario = Partial<Record<keyof CamposFormulario, string>>;

/* Sitios de competidores declarados por la empresa. Quedan fuera de
 * `CamposFormulario` a propósito: ese tipo es un mapa de campos de texto
 * obligatorios (lo recorren `validarPaso`, los errores y el componente
 * `Campo`), y esto es una lista opcional que nunca bloquea el envío. */

/** Cuántos acepta el formulario. */
export const MAX_COMPETIDORES = 3;

/** El campo pide el SITIO del competidor, así que le completamos el https://
 *  igual que en el sitio de la empresa. Solo si lo escrito parece un dominio:
 *  si en vez del sitio escribieron un nombre, prefijarlo daría una URL falsa,
 *  y preferimos guardar el nombre tal cual antes que inventar una dirección. */
export function normalizarSitioCompetidor(valor: string): string {
  const limpio = valor.trim();
  if (!limpio) return "";
  if (/^https?:\/\//i.test(limpio)) return limpio;
  return /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(limpio) ? `https://${limpio}` : limpio;
}

/** Deja la lista como la espera el endpoint: normalizada, sin vacíos, sin
 *  repetidos y hasta MAX_COMPETIDORES. La usan el form, el route handler y el
 *  análisis, así que el criterio es uno solo. */
export function sanitizarCompetidores(valores: readonly unknown[] | undefined | null): string[] {
  if (!Array.isArray(valores)) return [];
  const limpios: string[] = [];
  for (const valor of valores) {
    const limpio = typeof valor === "string" ? normalizarSitioCompetidor(valor) : "";
    if (!limpio) continue;
    // El mismo competidor cargado dos veces no agrega un punto de comparación.
    if (limpios.some((previo) => previo.toLowerCase() === limpio.toLowerCase())) continue;
    limpios.push(limpio);
    if (limpios.length === MAX_COMPETIDORES) break;
  }
  return limpios;
}

/** El endpoint valida con `z.url()`, que exige esquema: "tuempresa.com" daría
 *  400. Se lo agregamos nosotros en vez de hacerle aprender la regla. */
export function normalizarWebsite(valor: string): string {
  const limpio = valor.trim();
  if (!limpio) return "";
  if (/^https?:\/\//i.test(limpio)) return limpio;
  return `https://${limpio}`;
}

/** ¿Tiene forma de URL? El vacío cuenta como válido: que FALTE lo reporta
 *  `validarFormulario` con su propio mensaje, y el alta interna de la consola
 *  sí acepta empresas sin sitio. */
export function esUrlValida(valor: string): boolean {
  const normalizado = normalizarWebsite(valor);
  if (!normalizado) return true;
  let url: URL;
  try {
    url = new URL(normalizado);
  } catch {
    return false;
  }
  // Un poco más estricto que el endpoint: pedimos un dominio con punto para
  // atajar typos ("https://tuempresa") que el server aceptaría igual.
  return (
    (url.protocol === "http:" || url.protocol === "https:") &&
    url.hostname.includes(".") &&
    !url.hostname.startsWith(".") &&
    !url.hostname.endsWith(".")
  );
}

export function esEmailValido(valor: string): boolean {
  const limpio = valor.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(limpio);
}

/** Largo máximo de cada texto libre. El endpoint los hace cumplir. */
export const LARGOS = { name: 120, website: 300, red: 200, competidor: 160, contact_name: 120, contact_email: 254, whatsapp: 30 } as const;

const REDES = /(^|\.)(instagram|facebook|fb|tiktok|linkedin|twitter|x|youtube|linktr|wa|whatsapp)\.(com|ee|me)$/i;

/** Qué tiene de malo el sitio, o null si se puede analizar. Un perfil de
 *  Instagram en el lugar del sitio gastaría un análisis entero en nada. */
export function errorDeSitio(valor: string): string | null {
  if (!valor.trim()) return "Falta el sitio web";
  if (!esUrlValida(valor)) return "El sitio no es una URL válida";
  const url = new URL(normalizarWebsite(valor));
  if (REDES.test(url.hostname)) return "Acá va tu sitio web. Tu Instagram va en el campo de abajo";
  // Una IP o una URL con usuario y clave no es el sitio de una empresa.
  if (/^[\d.]+$/.test(url.hostname) || url.hostname.startsWith("[") || url.username || url.password) {
    return "El sitio no es una URL válida";
  }
  return null;
}

/** Direcciones de Instagram que no son un perfil. */
const NO_ES_PERFIL = ["p", "reel", "reels", "tv", "explore", "stories", "accounts", "direct"];

/** El usuario de Instagram de "@acme", "acme" o el link al perfil. null = no es
 *  un perfil de Instagram (otra red, una publicación, un error de tipeo). */
export function usuarioInstagram(valor: string): string | null {
  const limpio = valor.trim();
  const link = limpio.match(/^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/@?([^/?#\s]+)/i);
  const usuario = (link ? link[1] : limpio.replace(/^@/, "")).toLowerCase();
  if (link ? NO_ES_PERFIL.includes(usuario) : REDES.test(usuario)) return null;
  return /^[a-z0-9_](?:[a-z0-9_.]{0,28}[a-z0-9_])?$/.test(usuario) && !usuario.includes("..") ? usuario : null;
}

/** Siempre "@usuario". Lo que no es un perfil queda como lo escribieron, para
 *  que se vea junto al error. */
export function normalizarRed(valor: string): string {
  const usuario = usuarioInstagram(valor);
  return usuario ? `@${usuario}` : valor.trim();
}

/** El vacío cuenta como válido: que falte lo dice quien lo exige. */
export function esRedValida(valor: string): boolean {
  return !valor.trim() || usuarioInstagram(valor) !== null;
}

/** Entre 8 y 15 números, con los separadores que usa la gente. */
export function esWhatsappValido(valor: string): boolean {
  const limpio = valor.trim();
  if (!limpio) return true;
  const digitos = limpio.replace(/\D/g, "").length;
  return /^\+?[\d\s().-]+$/.test(limpio) && digitos >= 8 && digitos <= 15;
}

/** Los dos pasos del formulario del cliente. */
export type Paso = 1 | 2;

/** Qué campo se muestra en qué paso, en el orden de la pantalla. */
export const CAMPOS_PASO: Record<Paso, readonly (keyof CamposFormulario)[]> = {
  1: ["name", "website", "red", "vende", "zona", "provincia"],
  2: ["facturacion", "equipo", "cierre", "inversion", "rol", "contact_name", "contact_email", "whatsapp"],
};

/** Solo los errores del paso pedido. */
export function validarPaso(paso: Paso, campos: CamposFormulario): ErroresFormulario {
  const todos = validarFormulario(campos);
  const errores: ErroresFormulario = {};
  for (const campo of CAMPOS_PASO[paso]) {
    if (todos[campo]) errores[campo] = todos[campo];
  }
  return errores;
}

/** El primer campo con error, en el orden de la pantalla, y su paso. */
export function primerError(
  errores: ErroresFormulario,
): { paso: Paso; campo: keyof CamposFormulario } | null {
  for (const paso of [1, 2] as const) {
    const campo = CAMPOS_PASO[paso].find((c) => errores[c]);
    if (campo) return { paso, campo };
  }
  return null;
}

export function validarFormulario(campos: CamposFormulario): ErroresFormulario {
  const errores: ErroresFormulario = {};
  const elegir = (campo: keyof CamposFormulario, opciones: readonly string[], mensaje: string) => {
    if (!opciones.includes(campos[campo])) errores[campo] = mensaje;
  };

  if (!campos.name.trim()) errores.name = "Falta el nombre de la empresa";
  const sitio = errorDeSitio(campos.website);
  if (sitio) errores.website = sitio;
  if (!campos.red.trim()) errores.red = "Falta el Instagram de la empresa";
  else if (!esRedValida(campos.red)) errores.red = "Poné tu usuario de Instagram (@tuempresa) o el link al perfil";
  elegir("vende", VENDE, "Elegí qué venden");
  elegir("zona", ZONAS, "Elegí en qué zona venden");
  if (campos.zona === OTRA_PROVINCIA) elegir("provincia", PROVINCIAS, "Elegí la provincia");

  elegir("facturacion", FACTURACION, "Elegí una opción");
  elegir("equipo", EQUIPO, "Elegí una opción");
  elegir("cierre", CIERRE, "Elegí una opción");
  elegir("inversion", INVERSION, "Elegí una opción");
  elegir("rol", ROLES, "Elegí tu rol");
  if (!campos.contact_name.trim()) errores.contact_name = "Falta tu nombre";
  if (!campos.contact_email.trim()) errores.contact_email = "Falta tu email";
  else if (!esEmailValido(campos.contact_email)) errores.contact_email = "El email no es válido";
  if (!esWhatsappValido(campos.whatsapp)) {
    errores.whatsapp = "Poné el número con código de área, por ejemplo 11 2345 6789";
  }

  return errores;
}

/** Arma el JSON que espera el endpoint. Lo opcional viaja solo si se cargó.
 *  `honeypot` es el campo trampa y `captcha` el comprobante anti-bot y `codigo`
 *  el del pago: los juzga el endpoint. */
export function armarPayload(
  campos: CamposFormulario,
  competidores: readonly string[] = [],
  { honeypot = "", captcha = "", codigo = "" }: { honeypot?: string; captcha?: string; codigo?: string } = {},
) {
  const lista = sanitizarCompetidores(competidores);
  const red = normalizarRed(campos.red);
  const whatsapp = campos.whatsapp.trim();
  return {
    company_website_url: honeypot,
    codigo,
    name: campos.name.trim(),
    website: normalizarWebsite(campos.website),
    red,
    vende: campos.vende,
    zona: campos.zona,
    facturacion: campos.facturacion,
    equipo: campos.equipo,
    cierre: campos.cierre,
    inversion: campos.inversion,
    rol: campos.rol,
    contact_name: campos.contact_name.trim(),
    contact_email: campos.contact_email.trim().toLowerCase(),
    ...(campos.zona === OTRA_PROVINCIA ? { provincia: campos.provincia } : {}),
    ...(whatsapp ? { whatsapp } : {}),
    ...(lista.length > 0 ? { competidores: lista } : {}),
    ...(captcha ? { captcha } : {}),
  };
}
