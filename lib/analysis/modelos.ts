/** Los modelos de Claude que se pueden elegir en Configuración.
 *
 *  Sin imports de servidor: lo usan el selector (cliente), la server action
 *  (para validar) y el pipeline. Cada id tiene que estar también en PRECIOS
 *  (costo.ts); si no, el costo del análisis se registraría en $0. */

export type ModeloDisponible = {
  id: string;
  nombre: string;
  desc: string;
};

export const MODELOS: readonly ModeloDisponible[] = [
  {
    id: "claude-opus-5-6",
    nombre: "Claude Opus 5.6",
    desc: "El Opus más nuevo, al mismo precio que Opus 5.5. Todavía sin una auditoría real de prueba.",
  },
  {
    id: "claude-sonnet-5-6",
    nombre: "Claude Sonnet 5.6",
    desc: "El Sonnet más nuevo, al mismo precio que Sonnet 5.5. Todavía sin una auditoría real de prueba.",
  },
  {
    id: "claude-opus-5-5",
    nombre: "Claude Opus 5.5",
    desc: "El que se usó en las auditorías reales hasta ahora. Mejor criterio para leer los hechos y escribir los hallazgos.",
  },
  {
    id: "claude-sonnet-5-5",
    nombre: "Claude Sonnet 5.5",
    desc: "Buen equilibrio entre calidad y costo. Mismo precio que Sonnet 5, con caché más barato.",
  },
  {
    id: "claude-haiku-5-5",
    nombre: "Claude Haiku 5.5",
    desc: "El más barato y rápido, con menos profundidad en el análisis.",
  },
  {
    id: "claude-opus-5",
    nombre: "Claude Opus 5",
    desc: "Generación anterior de Opus.",
  },
  {
    id: "claude-sonnet-5",
    nombre: "Claude Sonnet 5",
    desc: "Generación anterior de Sonnet.",
  },
  {
    id: "claude-opus-4-8",
    nombre: "Claude Opus 4.8",
    desc: "Dos generaciones atrás, al mismo precio que Opus 5.",
  },
  {
    id: "claude-haiku-4-5",
    nombre: "Claude Haiku 4.5",
    desc: "Generación anterior de Haiku.",
  },
];

/** Opus 5.6, Sonnet 5.6, Opus 5.5 y Haiku 5.5 piensan por defecto con
 *  esfuerzo "medium"; los demás modelos de la lista, con "high". Para que
 *  elegir uno nuevo no baje la profundidad de la auditoría sin que nadie lo
 *  decida, a esos se les pide "high" explícito. A los demás no se les manda nada (Haiku 4.5 rechaza el
 *  parámetro). Devuelve el fragmento listo para esparcir en el pedido. */
const CON_ESFUERZO_EXPLICITO = ["claude-opus-5-6", "claude-sonnet-5-6", "claude-opus-5-5", "claude-haiku-5-5"];

/** Modelos que rechazan con un 400 ("bound to a different conversation") un
 *  pedido en el que cambió algo anterior a su razonamiento: las herramientas,
 *  el system o un mensaje viejo. Con ellos el cupo de búsquedas no se ajusta
 *  entre llamadas (cambiaría `tools`): el tope se sigue cumpliendo porque, al
 *  agotarse, la llamada siguiente va en modo cierre. En Opus 5.5 y los otros
 *  5.5 el mismo cambio no da error. */
const CHEQUEO_ESTRICTO = ["claude-opus-5-6", "claude-sonnet-5-6"];

export function herramientasFijas(model: string): boolean {
  return CHEQUEO_ESTRICTO.some((id) => model === id || model.startsWith(`${id}-`));
}

export function configEsfuerzo(model: string): { output_config?: { effort: "high" } } {
  return CON_ESFUERZO_EXPLICITO.some((id) => model === id || model.startsWith(`${id}-`))
    ? { output_config: { effort: "high" } }
    : {};
}

export function esModeloDisponible(id: string): boolean {
  return MODELOS.some((m) => m.id === id);
}
