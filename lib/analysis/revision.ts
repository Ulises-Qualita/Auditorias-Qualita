import "server-only";

import { normalizarDominio } from "./collectors/checkDmarc";
import { dominiosConMercado, leerPagina, MAX_LECTURAS, reservarMercado, type LecturaPagina } from "./lecturas";
import type { AnalysisOutput } from "./schema";
import type { BusquedaHecha } from "./websearch";

/** La revisión de lo investigado, antes de dar por cerrada la auditoría.
 *
 *  El prompt pide leer la home de cada competidor y buscar sus redes, pero el
 *  modelo a veces cierra antes: en ABV no leyó ninguna página y dejó la mitad
 *  de las búsquedas sin usar, y toda la tabla salió "a validar". Acá el código
 *  mira qué quedó pendiente y se lo pide UNA vez. La respuesta es solo lo que
 *  cambia, no el informe entero: reescribirlo costaría casi otra auditoría. */

export function pedidoDeRevision(
  output: AnalysisOutput,
  lecturas: LecturaPagina[],
  busquedas: BusquedaHecha[],
  busquedasRestantes: number,
  /** Si el código vio anuncios de la empresa en cada canal. */
  pautaPropia: { google: boolean; meta: boolean } = { google: false, meta: false },
): string | null {
  const competidores = output.mapa_sector ?? [];
  const puedeBuscar = busquedasRestantes > 0;
  const pendientes: string[] = [];

  const sinLeer = lecturas.length < MAX_LECTURAS ? sinLectura(output, lecturas) : [];
  if (sinLeer.length > 0) {
    pendientes.push(`Leé con leer_pagina la home de: ${sinLeer.map((c) => `${c.nombre} (${c.sitio})`).join(", ")}.`);
  }

  const sinSitio = puedeBuscar ? competidores.filter((c) => !c.sitio) : [];
  if (sinSitio.length > 0) {
    pendientes.push(
      `Buscá el sitio propio de: ${sinSitio.map((c) => c.nombre).join(", ")}, y leé su home. Si no lo encontrás, reemplazalo por otro competidor real que tenga sitio (salvo que lo haya declarado la empresa).`,
    );
  }

  const sinInstagram = puedeBuscar
    ? competidores.filter((c) => !c.instagram && !busquedas.some((b) => buscaInstagramDe(b.query, c.nombre)))
    : [];
  if (sinInstagram.length > 0) {
    pendientes.push(
      `Buscá el Instagram (una búsqueda por cada uno) de: ${sinInstagram.map((c) => c.nombre).join(", ")}. Anotá los seguidores solo si los ves.`,
    );
  }

  if (pautaPropia.google && !output.google_ads) {
    pendientes.push("facts.mercado trae anuncios en Google (de la empresa, o de otros sobre su marca) y falta el bloque google_ads: escribilo.");
  }
  if (pautaPropia.meta && !output.meta_ads) {
    pendientes.push("facts.mercado trae anuncios de la empresa en Meta y falta el bloque meta_ads: escribilo.");
  }

  if (pendientes.length === 0) return null;
  return [
    "El JSON está bien, pero quedó trabajo pendiente que tenés presupuesto para hacer:",
    ...pendientes.map((texto) => `- ${texto}`),
    "Hacelo ahora. Si la home de un competidor enlaza una página de contacto con formulario, leé una para la lámina de captación.",
    'Después devolvé un JSON con SOLO los campos de primer nivel que cambian, cada uno completo (por ejemplo "mapa_sector", "sector", "captacion", "google_ads", "meta_ads", "medicion_deck", "redes_ficha", "score_canales"). Lo que no mandes queda como estaba. Valen las mismas reglas y los mismos topes: lo que sigas sin poder ver va "a validar". Solo JSON.',
  ].join("\n");
}

/** Suma a lo ya validado lo que cambió. Si el resultado no cumple el esquema
 *  lo decide quien llama: el original sigue sirviendo. */
export function fusionar(base: AnalysisOutput, cambios: unknown): unknown {
  if (!cambios || typeof cambios !== "object" || Array.isArray(cambios)) return base;
  return { ...base, ...Object.fromEntries(Object.entries(cambios).filter(([, valor]) => valor != null)) };
}

/** Red de seguridad: la home de un competidor que igual quedó sin leer la lee
 *  el código al guardar. No cuesta tokens y completa la tabla de medición. */
export async function completarLecturas(
  output: AnalysisOutput,
  lecturas: LecturaPagina[],
  dominioCliente: string | null,
  provincia: string | null = null,
): Promise<LecturaPagina[]> {
  const registro = { conMercado: dominiosConMercado(lecturas) };
  const cupo = Math.max(0, MAX_LECTURAS - lecturas.length);
  const nuevas = await Promise.all(
    sinLectura(output, lecturas)
      .slice(0, cupo)
      .map((c) =>
        leerPagina(
          c.sitio!,
          "competidor",
          dominioCliente,
          reservarMercado(registro, c.sitio!) ? { nombre: c.nombre, provincia } : null,
        ),
      ),
  );
  return [...lecturas, ...nuevas];
}

function sinLectura(output: AnalysisOutput, lecturas: LecturaPagina[]) {
  const leidos = new Set(lecturas.map((lectura) => lectura.dominio));
  return (output.mapa_sector ?? []).filter((c) => {
    const dominio = c.sitio ? normalizarDominio(c.sitio) : null;
    return dominio !== null && !leidos.has(dominio);
  });
}

/** "AT Developers" se da por buscado con "at developers instagram" o con
 *  "atdevelopers instagram". */
function buscaInstagramDe(query: string, nombre: string): boolean {
  const plano = (texto: string) =>
    texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return /instagram/i.test(query) && plano(query).includes(plano(nombre));
}
