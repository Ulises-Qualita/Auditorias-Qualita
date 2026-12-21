/** El nombre de la empresa como lo escribe ella. En el formulario alguien puso
 *  "Abv" y el informe salía así, con "ABV" en el resto de los textos.
 *
 *  Solo cambian mayúsculas y tildes: el nombre sigue siendo el que cargaron.
 *  Un título todo en mayúsculas es un estilo, no una marca, salvo en una sigla. */

const LARGO_SIGLA = 5;

const plano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function comoSeEscribe(nombre: string, textos: Array<string | null | undefined>): string {
  const limpio = nombre.trim();
  const palabras = plano(limpio).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (palabras.length === 0) return nombre;

  const veces = new Map<string, number>();
  for (const texto of textos) {
    if (!texto) continue;
    const tramos = [...texto.normalize("NFC").matchAll(/[\p{L}\p{N}]+/gu)];
    for (let i = 0; i + palabras.length <= tramos.length; i++) {
      const grupo = tramos.slice(i, i + palabras.length);
      if (!grupo.every((t, j) => plano(t[0]) === palabras[j])) continue;
      const ultimo = grupo[grupo.length - 1];
      const forma = texto.normalize("NFC").slice(grupo[0].index, ultimo.index + ultimo[0].length);
      // Con otra puntuación en el medio no es el nombre, son palabras sueltas.
      if (plano(forma) !== plano(limpio)) continue;
      const gritado = forma === forma.toUpperCase() && forma.length > LARGO_SIGLA;
      if (forma === forma.toLowerCase() || gritado) continue;
      veces.set(forma, (veces.get(forma) ?? 0) + 1);
    }
  }
  return [...veces].sort((a, b) => b[1] - a[1])[0]?.[0] ?? limpio;
}

type ConTextos = {
  seo?: { title?: string | null; h1Texts?: string[] } | null;
  mercado?: { ficha?: { nombre?: string | null } | null } | null;
  recorrido?: { dominios?: Array<{ relacion?: string; paginas?: Array<{ titulo?: string | null }> }> } | null;
};

/** Dónde se presenta la empresa con su nombre: su sitio y su ficha de Google. */
export function textosDeMarca(facts: unknown): Array<string | null | undefined> {
  const f = (facts ?? {}) as ConTextos;
  const paginas = f.recorrido?.dominios?.find((d) => d.relacion === "principal")?.paginas ?? [];
  return [f.seo?.title, ...(f.seo?.h1Texts ?? []), f.mercado?.ficha?.nombre, ...paginas.map((p) => p.titulo)];
}
