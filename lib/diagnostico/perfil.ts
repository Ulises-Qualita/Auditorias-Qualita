/** Las opciones del formulario del cliente. Fuente única: las usan el form, la
 *  validación y el zod del endpoint, y se guardan con este mismo texto. */

export const VENDE = ["Producto físico", "Servicio", "Proyectos o inmuebles", "Otro"] as const;

export const OTRA_PROVINCIA = "Otra provincia";
export const ZONAS = ["CABA", "Provincia de Buenos Aires", OTRA_PROVINCIA, "Todo el país"] as const;

/** Sin CABA ni Buenos Aires, que tienen su propia opción. */
export const PROVINCIAS = [
  "Catamarca",
  "Chaco",
  "Chubut",
  "Córdoba",
  "Corrientes",
  "Entre Ríos",
  "Formosa",
  "Jujuy",
  "La Pampa",
  "La Rioja",
  "Mendoza",
  "Misiones",
  "Neuquén",
  "Río Negro",
  "Salta",
  "San Juan",
  "San Luis",
  "Santa Cruz",
  "Santa Fe",
  "Santiago del Estero",
  "Tierra del Fuego",
  "Tucumán",
] as const;

export const NO_DICE = "Prefiero no decirlo";
export const FACTURACION = [
  "Menos de $20M",
  "$20M a $50M",
  "$50M a $150M",
  "$150M a $300M",
  "Más de $300M",
  NO_DICE,
] as const;

export const EQUIPO = ["No, vendo yo", "1 a 2 personas", "3 a 5", "Más de 5"] as const;
export const CIERRE = ["En el día", "Unas semanas", "Meses"] as const;
export const INVERSION = [
  "Nada",
  "Menos de $500.000",
  "$500.000 a $2M",
  "$2M a $5M",
  "Más de $5M",
] as const;
export const ROLES = ["Dueño o socio", "Director o gerente", "Marketing", "Otro"] as const;

/** Lo que la empresa declara de su negocio (`companies.perfil`). Es lo que lee
 *  Claude: el email, el WhatsApp y el rol son de la persona y van aparte. */
export type Perfil = {
  red: string | null;
  zona: string;
  facturacion: string;
  equipo: string;
  cierre: string;
  inversion: string;
};

const CLAVES = ["red", "zona", "facturacion", "equipo", "cierre", "inversion"] as const;

/** Lee `companies.perfil` sin confiar en su forma: solo las claves conocidas. */
export function leerPerfil(crudo: unknown): Partial<Perfil> | null {
  if (typeof crudo !== "object" || crudo === null) return null;
  const perfil: Partial<Perfil> = {};
  for (const clave of CLAVES) {
    const valor = (crudo as Record<string, unknown>)[clave];
    if (typeof valor === "string" && valor.trim()) perfil[clave] = valor.trim();
  }
  return Object.keys(perfil).length > 0 ? perfil : null;
}

/** La zona como la espera `companies.province`, que ubica las búsquedas. "Todo
 *  el país" no es un lugar: va null y la búsqueda queda en Argentina. */
export function provinciaDe(zona: string, provincia: string | null | undefined): string | null {
  if (zona === "CABA") return "Ciudad Autónoma de Buenos Aires";
  if (zona === OTRA_PROVINCIA) return provincia ?? null;
  return zona === "Todo el país" ? null : zona;
}
