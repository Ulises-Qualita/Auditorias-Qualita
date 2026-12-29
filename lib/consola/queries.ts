import { leerPerfil, type Perfil } from "@/lib/diagnostico/perfil";
import "server-only";

import { createServerSupabase } from "@/lib/supabase/server";
import {
  CANALES_MADUREZ,
  ESTADOS_LEAD,
  type CanalMadurez,
  type EstadoLead,
} from "@/lib/consola/leads";

/** Lecturas de la consola.
 *
 *  Todo pasa por el cliente CON sesión (lib/supabase/server), no por el admin:
 *  esto es lectura autenticada del equipo y tiene que quedar sujeta a las
 *  policies de SELECT (docs/rls-policies.sql). El service_role queda para el
 *  pipeline y el form público, que corren sin usuario.
 *
 *  Criterio general: contar en Postgres (`head: true`, payload cero) y traer
 *  solo las columnas que se muestran. En particular `results` nunca se baja
 *  entero: incluye `facts`, con el listado completo de URLs internas del
 *  sitio analizado. */

/** Una empresa como la devuelve el join. Supabase infiere el embed como
 *  objeto o array según el caso, así que se normaliza con `unoDe`. */
export type EmpresaFila = {
  name: string;
  website: string | null;
  province: string | null;
  industry: string | null;
  contact_name: string | null;
  contact_email: string | null;
};

export type DiagnosticoFila = {
  id: string;
  created_at: string;
  status: string;
  lead_status: EstadoLead | null;
  score_general: number | null;
  empresa: EmpresaFila | null;
};

/** Los leads son los diagnósticos que entraron por el form público. Los que
 *  genera el equipo desde la consola (origen 'consola') viven en su propia
 *  solapa y no cuentan en el badge, el embudo ni las métricas del panel. */
const ORIGEN_LEAD = "formulario";

function unoDe<T>(valor: T | T[] | null): T | null {
  if (Array.isArray(valor)) return valor[0] ?? null;
  return valor ?? null;
}

/* ----------------------------------------------------------------
 * Conteos
 * ---------------------------------------------------------------- */

export type ConteosLead = Record<EstadoLead, number> & { total: number };

/** Un count por estado + el total, en paralelo y con `head: true`: cuenta
 *  Postgres y no viaja ni una fila. Alimenta los tiles del panel, el embudo y
 *  los contadores de los filtros de la tabla. */
export async function contarLeads(): Promise<ConteosLead> {
  const supabase = await createServerSupabase();

  const contar = async (estado?: EstadoLead) => {
    let query = supabase
      .from("diagnostics")
      .select("*", { count: "exact", head: true })
      .eq("origen", ORIGEN_LEAD);
    if (estado) query = query.eq("lead_status", estado);
    const { count } = await query;
    return count ?? 0;
  };

  const [total, ...porEstado] = await Promise.all([
    contar(),
    ...ESTADOS_LEAD.map((estado) => contar(estado)),
  ]);

  const conteos = { total } as ConteosLead;
  ESTADOS_LEAD.forEach((estado, i) => {
    conteos[estado] = porEstado[i];
  });
  return conteos;
}

/* ----------------------------------------------------------------
 * Madurez promedio general
 * ---------------------------------------------------------------- */

/** PostgREST sabe hacer avg(), pero las funciones de agregación dependen de
 *  que estén habilitadas en el proyecto, así que no se asume. Se trae una
 *  sola columna numérica de las filas ya puntuadas y se promedia acá: con el
 *  volumen de la consola es irrelevante, y si algún día molesta se resuelve
 *  con una vista. */
export async function madurezPromedio(): Promise<number | null> {
  const supabase = await createServerSupabase();

  const { data } = await supabase
    .from("diagnostics")
    .select("score_general")
    .eq("origen", ORIGEN_LEAD)
    .not("score_general", "is", null);

  const scores = (data ?? [])
    .map((fila) => Number(fila.score_general))
    .filter((n) => Number.isFinite(n));

  if (scores.length === 0) return null;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

/* ----------------------------------------------------------------
 * Rubros
 * ---------------------------------------------------------------- */

export type Rubro = { nombre: string; cantidad: number };

/** Agrupar en SQL pediría una vista o un RPC; por ahora se trae una sola
 *  columna de texto y se cuenta acá. Si esto crece, la versión buena es una
 *  vista con `select industry, count(*) ... group by industry`.
 *
 *  Se entra por diagnostics y no por companies para poder filtrar el origen:
 *  el origen es del diagnóstico, no de la empresa. */
export async function rubrosMasDiagnosticados(limite = 5): Promise<Rubro[]> {
  const supabase = await createServerSupabase();

  const { data } = await supabase
    .from("diagnostics")
    .select("companies(industry)")
    .eq("origen", ORIGEN_LEAD);

  const filas = (data ?? []) as unknown as {
    companies: { industry: string | null } | { industry: string | null }[] | null;
  }[];

  const cuenta = new Map<string, number>();
  for (const fila of filas) {
    const rubro = (unoDe(fila.companies)?.industry ?? "").trim();
    if (!rubro) continue;
    cuenta.set(rubro, (cuenta.get(rubro) ?? 0) + 1);
  }

  return [...cuenta.entries()]
    .map(([nombre, cantidad]) => ({ nombre, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, limite);
}

/* ----------------------------------------------------------------
 * Madurez por canal
 * ---------------------------------------------------------------- */

export type MadurezCanal = { id: CanalMadurez; label: string; promedio: number; base: number };

/** La madurez de cada canal vive dentro del jsonb `results` (escala 1 a 5).
 *  Se proyectan SOLO esos paths con la sintaxis `->` de PostgREST, así el
 *  results completo se queda en la base. A futuro, si esto se consulta
 *  seguido, conviene materializar una columna generada por canal y ordenar por
 *  ellas.
 *
 *  Los informes viejos (dos pilares, `results->infra`) no matchean estos
 *  paths: devuelven null y quedan fuera del promedio, que es lo correcto —
 *  fueron generados con otro método y no son comparables. */
export async function madurezPorCanal(): Promise<MadurezCanal[]> {
  const supabase = await createServerSupabase();

  const { data } = await supabase
    .from("diagnostics")
    .select(
      [
        "sitio:results->canales->sitio->madurez",
        "contacto:results->canales->contacto->madurez",
        "orden:results->canales->orden->madurez",
        "busqueda:results->canales->busqueda->madurez",
        "medicion:results->canales->medicion->madurez",
      ].join(", "),
    )
    .eq("origen", ORIGEN_LEAD)
    .in("status", ["preliminary", "sent"]);

  const filas = (data ?? []) as unknown as Record<CanalMadurez, unknown>[];

  return CANALES_MADUREZ.map(({ id, label }) => {
    const valores = filas
      .map((fila) => Number(fila[id]))
      .filter((n) => Number.isFinite(n) && n > 0);

    // Sobre 5, expresado en porcentaje para la barra.
    const promedio =
      valores.length === 0
        ? 0
        : Math.round((valores.reduce((a, b) => a + b, 0) / valores.length / 5) * 100);

    return { id, label, promedio, base: valores.length };
  });
}

/* ----------------------------------------------------------------
 * Filas
 * ---------------------------------------------------------------- */

const COLUMNAS_EMPRESA = "name, website, province, industry, contact_name, contact_email";

const COLUMNAS_FILA = `id, created_at, status, lead_status, score_general, companies(${COLUMNAS_EMPRESA})`;

type FilaCruda = Omit<DiagnosticoFila, "empresa"> & {
  companies: EmpresaFila | EmpresaFila[] | null;
};

function normalizar(filas: FilaCruda[]): DiagnosticoFila[] {
  return filas.map(({ companies, ...resto }) => ({ ...resto, empresa: unoDe(companies) }));
}

/** Los últimos que entraron y todavía nadie tocó. */
export async function ultimosNuevos(limite = 5): Promise<DiagnosticoFila[]> {
  const supabase = await createServerSupabase();

  const { data } = await supabase
    .from("diagnostics")
    .select(COLUMNAS_FILA)
    .eq("origen", ORIGEN_LEAD)
    .eq("lead_status", "nuevo")
    .order("created_at", { ascending: false })
    .limit(limite);

  return normalizar((data ?? []) as unknown as FilaCruda[]);
}

/** Listado de la tabla. El filtro por estado se resuelve en la base: la
 *  página lo lee del query param, así el estado vive en la URL. */
export async function listarDiagnosticos(estado?: EstadoLead): Promise<DiagnosticoFila[]> {
  const supabase = await createServerSupabase();

  let query = supabase
    .from("diagnostics")
    .select(COLUMNAS_FILA)
    .eq("origen", ORIGEN_LEAD)
    .order("created_at", { ascending: false });

  if (estado) query = query.eq("lead_status", estado);

  const { data } = await query;
  return normalizar((data ?? []) as unknown as FilaCruda[]);
}

export type OrigenDiagnostico = "formulario" | "consola";

export type InternoFila = DiagnosticoFila & { creado_por: string | null };

/** Los diagnósticos que generó el equipo desde la consola. No son leads: no
 *  tienen contacto y no pasan por el embudo. */
export async function listarInternos(): Promise<InternoFila[]> {
  const supabase = await createServerSupabase();

  const { data } = await supabase
    .from("diagnostics")
    .select(`${COLUMNAS_FILA}, creado_por`)
    .eq("origen", "consola")
    .order("created_at", { ascending: false });

  const filas = (data ?? []) as unknown as (FilaCruda & { creado_por: string | null })[];
  return filas.map(({ companies, ...resto }) => ({ ...resto, empresa: unoDe(companies) }));
}

export type DatosFormulario = {
  perfil: Partial<Perfil> | null;
  contact_whatsapp: string | null;
  contact_rol: string | null;
  competidores: string[] | null;
};

/** Lo que cargó la empresa en el formulario. Va aparte y tolera el error: sin
 *  docs/migracion-formulario.sql, el detalle se tiene que poder abrir igual. */
export async function datosDelFormulario(diagnosticId: string): Promise<DatosFormulario | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("diagnostics")
    .select("companies(perfil, contact_whatsapp, contact_rol, competidores)")
    .eq("id", diagnosticId)
    .maybeSingle();
  if (error) {
    console.warn(`[consola] sin datos del formulario (¿falta docs/migracion-formulario.sql?): ${error.message}`);
    return null;
  }
  const empresa = unoDe((data as unknown as { companies: DatosFormulario | DatosFormulario[] | null } | null)?.companies ?? null);
  return empresa ? { ...empresa, perfil: leerPerfil(empresa.perfil) } : null;
}

export type PagoDetalle = { monto: number; estado: string; pagado_en: string | null; mp_payment_id: string | null };

/** El pago que habilitó el diagnóstico. Tolera que falte docs/migracion-pagos.sql. */
export async function pagoDelDiagnostico(diagnosticId: string): Promise<PagoDetalle | null> {
  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("pagos")
    .select("monto, estado, pagado_en, mp_payment_id")
    .eq("diagnostic_id", diagnosticId)
    .maybeSingle();
  return data as PagoDetalle | null;
}

export type DiagnosticoDetalle = DiagnosticoFila & {
  origen: OrigenDiagnostico;
  creado_por: string | null;
  score_infra: number | null;
  score_marca: number | null;
  method_version: string | null;
  reviewed_by: string | null;
  updated_at: string | null;
  /** El token del informe público. null si por algún motivo no se creó. */
  token: string | null;
  /** Crudo: lo parsea la página con el esquema interno (lib/consola/facts). */
  results: unknown;
};

/** El detalle interno. Acá SÍ se trae `results` completo —con `facts`— porque
 *  la vista del equipo tiene que poder auditar de dónde salió cada hallazgo.
 *  La página lo renderiza en el servidor: el blob no viaja como props a
 *  ningún componente cliente. */
export async function diagnosticoCompleto(id: string): Promise<DiagnosticoDetalle | null> {
  const supabase = await createServerSupabase();

  const { data, error } = await supabase
    .from("diagnostics")
    .select(
      `id, created_at, updated_at, status, lead_status, score_general, score_infra, score_marca,
       method_version, reviewed_by, results, origen, creado_por,
       companies(${COLUMNAS_EMPRESA}), share_tokens(token)`,
    )
    .eq("id", id)
    .maybeSingle();

  // Un error de la query no es "no existe": sin esto se mostraba un 404 y la
  // causa real (columna, policy, relación) quedaba escondida.
  if (error) throw new Error(`No se pudo leer el diagnóstico ${id}: ${error.message}`);
  if (!data) return null;

  const fila = data as unknown as FilaCruda & {
    origen: OrigenDiagnostico;
    creado_por: string | null;
    score_infra: number | null;
    score_marca: number | null;
    method_version: string | null;
    reviewed_by: string | null;
    updated_at: string | null;
    results: unknown;
    share_tokens: { token: string } | { token: string }[] | null;
  };

  const { companies, share_tokens, ...resto } = fila;

  return {
    ...resto,
    empresa: unoDe(companies),
    token: unoDe(share_tokens)?.token ?? null,
  };
}

export type PagoFila = {
  id: string;
  email: string;
  monto: number;
  estado: string;
  mp_payment_id: string | null;
  created_at: string;
  pagado_en: string | null;
  usado_en: string | null;
  diagnostic_id: string | null;
};

/** Los últimos pagos, del más nuevo al más viejo. Tolera que falte
 *  docs/migracion-pagos.sql (devuelve null y la pantalla lo explica). */
export async function ultimosPagos(cantidad = 20): Promise<PagoFila[] | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("pagos")
    .select("id, email, monto, estado, mp_payment_id, created_at, pagado_en, usado_en, diagnostic_id")
    .order("created_at", { ascending: false })
    .limit(cantidad);
  if (error) return null;
  return data as PagoFila[];
}

/* ----------------------------------------------------------------
 * Auditorías pagas
 * ---------------------------------------------------------------- */

export type AuditoriaPaga = {
  pagoId: string;
  email: string;
  monto: number;
  estadoPago: string;
  simulado: boolean;
  pagadoEn: string | null;
  creadoEn: string;
  diagnostico: {
    id: string;
    created_at: string;
    status: string;
    lead_status: EstadoLead | null;
    score_general: number | null;
  } | null;
  empresa:
    | (EmpresaFila & { contact_whatsapp: string | null; contact_rol: string | null; perfil: Partial<Perfil> | null })
    | null;
};

type EmpresaCruda = EmpresaFila & { contact_whatsapp: string | null; contact_rol: string | null; perfil: unknown };
type PagoCrudo = {
  id: string;
  email: string;
  monto: number;
  estado: string;
  mp_payment_id: string | null;
  created_at: string;
  pagado_en: string | null;
  diagnostics: DiagCrudo | DiagCrudo[] | null;
};
type DiagCrudo = NonNullable<AuditoriaPaga["diagnostico"]> & { companies: EmpresaCruda | EmpresaCruda[] | null };

/** Las auditorías que entraron pagando: un pago acreditado (o devuelto) con su
 *  auditoría, si ya completaron el formulario. Los pagos pendientes no entran:
 *  todavía no son clientes. Tolera que falte docs/migracion-pagos.sql o
 *  docs/migracion-formulario.sql (devuelve null y la pantalla lo explica). */
export async function listarAuditoriasPagas(): Promise<AuditoriaPaga[] | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("pagos")
    .select(
      `id, email, monto, estado, mp_payment_id, created_at, pagado_en,
       diagnostics(id, created_at, status, lead_status, score_general,
         companies(${COLUMNAS_EMPRESA}, contact_whatsapp, contact_rol, perfil))`,
    )
    .in("estado", ["pagado", "devuelto"])
    .order("pagado_en", { ascending: false, nullsFirst: false });
  if (error) {
    console.warn(`[consola] no se pudieron leer las auditorías pagas: ${error.message}`);
    return null;
  }
  return ((data ?? []) as unknown as PagoCrudo[]).map((p) => {
    const diag = unoDe(p.diagnostics);
    const empresa = diag ? unoDe(diag.companies) : null;
    return {
      pagoId: p.id,
      email: p.email,
      monto: p.monto,
      estadoPago: p.estado,
      simulado: !!p.mp_payment_id?.startsWith("simulado-"),
      pagadoEn: p.pagado_en,
      creadoEn: p.created_at,
      diagnostico: diag
        ? {
            id: diag.id,
            created_at: diag.created_at,
            status: diag.status,
            lead_status: diag.lead_status,
            score_general: diag.score_general,
          }
        : null,
      empresa: empresa ? { ...empresa, perfil: leerPerfil(empresa.perfil) } : null,
    };
  });
}
