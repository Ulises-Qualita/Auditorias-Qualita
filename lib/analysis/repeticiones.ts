import type { SiteFacts } from "./collect";
import type { AnalysisOutput } from "./schema";

/** Cada dato se explica en una sola lámina, y la síntesis los junta. El prompt
 *  lo pide desde analysis-2.6.0 y no alcanzó: en ABV las cifras de anuncios
 *  salían en cuatro láminas y el caso del WhatsApp ajeno en siete. Acá el
 *  código lo mide, y la revisión (revision.ts) pide reescribir lo que sobra. */

type Activo = AnalysisOutput["activos"][number];

/** Una tarjeta del punto de partida que cuenta algo que tiene su propia lámina
 *  (anuncios, opiniones, posiciones, medición). Seguidores sí va: la audiencia
 *  es un activo de la empresa. */
export function esDeOtraLamina({ dato, etiqueta }: Activo): boolean {
  return /★|anuncio|pauta|reseñ|opini[oó]n|b[uú]squeda|google ads|meta ads|analytics|p[ií]xel/i.test(`${dato} ${etiqueta}`);
}

type Lamina = keyof AnalysisOutput;

/** Lo que se lee en cada lámina. Quedan afuera la síntesis (es la que junta),
 *  las tablas que completa el código y lo que solo ve la consola. */
function textosPorLamina(o: AnalysisOutput): Array<[Lamina, unknown]> {
  const pauta = (p: AnalysisOutput["google_ads"]) => p && [p.titulo, p.nota, p.conclusion, p.explicacion];
  return [
    ["tesis", o.tesis],
    ["escena", o.escena],
    ["recorrido", o.recorrido],
    ["titulos", o.titulos],
    ["home", o.home],
    ["modelo", o.modelo],
    ["captacion", o.captacion],
    ["estructura", o.estructura],
    ["seo", o.seo && [o.seo.titulo, o.seo.nota, o.seo.conclusion]],
    ["google_ads", pauta(o.google_ads)],
    ["meta_ads", pauta(o.meta_ads)],
    ["redes_ficha", o.redes_ficha],
    ["medicion_deck", o.medicion_deck],
    ["sector", o.sector && [o.sector.titulo, o.sector.propio.sitio, o.sector.urgencia, o.sector.oportunidad]],
    ["score_canales", o.score_canales],
    ["plan", o.plan],
    ["conclusiones", o.conclusiones?.metodo],
  ];
}

const CIFRAS: Array<{ que: string; patron: RegExp; duenias: Lamina[] }> = [
  { que: "la cantidad de anuncios", patron: /\d+\s+anuncios/i, duenias: ["google_ads", "meta_ads"] },
  { que: "la nota o las opiniones de la ficha de Google", patron: /\d\s*★|\d+\s+(opiniones|reseñas)/i, duenias: ["redes_ficha"] },
  { que: "los seguidores", patron: /\d+\s*(k|mil)?\s+seguidores/i, duenias: ["redes_ficha"] },
  { que: "en cuántas búsquedas aparece", patron: /\d+ de (las )?\d+ b[uú]squedas/i, duenias: ["seo"] },
  { que: "cuántos WhatsApp distintos hay", patron: /\d+\s+(n[uú]meros|whatsapp)/i, duenias: ["medicion_deck"] },
];

const plano = (texto: string) =>
  texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Las repeticiones, una línea por dato: qué es y en qué campos sobra. */
export function repeticiones(output: AnalysisOutput, facts: SiteFacts): Array<{ que: string; campos: Lamina[] }> {
  const laminas = textosPorLamina(output)
    .filter(([, contenido]) => contenido)
    .map(([campo, contenido]) => [campo, JSON.stringify(contenido)] as const);

  const halladas = CIFRAS.map(({ que, patron, duenias }) => ({
    que,
    campos: laminas.filter(([campo, texto]) => !duenias.includes(campo) && patron.test(texto)).map(([campo]) => campo),
  }));

  // El tercero que recibe consultas tiene su lámina, que escribe el código. En
  // Google Ads puede nombrarse: ahí es quien anuncia sobre la marca.
  const terceros = new Set((facts.recorrido?.consultas ?? []).flatMap((c) => (c.tercero ? [c.tercero] : [])));
  for (const tercero of terceros) {
    const clave = plano(tercero.replace(/^www\./, "").split(".")[0]);
    if (clave.length < 4) continue;
    halladas.push({
      que: `que ${tercero} recibe consultas (tiene su lámina, "Quién recibe la consulta")`,
      campos: laminas.filter(([campo, texto]) => campo !== "google_ads" && plano(texto).includes(clave)).map(([campo]) => campo),
    });
  }
  return halladas.filter(({ campos }) => campos.length > 0);
}
