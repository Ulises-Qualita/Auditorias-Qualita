import "server-only";

/** Los registros DNS del dominio que manda los mails (el de EMAIL_FROM), para
 *  mostrar en la consola cuáles están y cuáles faltan.
 *
 *  Mira lo publicado en el DNS, no lo que Resend espera: la clave de la app
 *  solo permite enviar. Por eso los valores propios de la cuenta (DKIM, SPF)
 *  se mandan a copiar de Resend y no se sugieren acá.
 *
 *  Va por DNS sobre HTTPS y no por el DNS de la máquina, que puede tener
 *  guardada una respuesta vieja justo cuando se acaba de cargar un registro. */

export type Registro = {
  nombre: "DKIM" | "SPF" | "MX de rebotes" | "DMARC";
  para: string;
  tipo: "TXT" | "MX";
  host: string;
  /** "sin_respuesta" = el DNS falló: no se sabe, que no es lo mismo que falta. */
  estado: "ok" | "mejorar" | "falta" | "sin_respuesta";
  valor: string | null;
  /** Qué hacer, si hay algo para hacer. */
  accion: string | null;
  /** Valor listo para copiar, cuando no depende de la cuenta de Resend. */
  sugerido: string | null;
};

const TIMEOUT_MS = 5_000;
const TIPO_DNS = { TXT: 16, MX: 15 } as const;
const COPIAR = "Copiá el valor de Resend → Domains → Records.";

/** "Equipo <hola@qualita.studio>" → "qualita.studio". */
export function dominioDeEnvio(remitente = process.env.EMAIL_FROM): string | null {
  return remitente?.match(/@([a-z0-9.-]+\.[a-z]{2,})/i)?.[1].toLowerCase() ?? null;
}

export async function registrosDelDominio(dominio: string): Promise<Registro[]> {
  const [dkim, spf, mx, dmarc] = await Promise.all([
    consultar(`resend._domainkey.${dominio}`, "TXT"),
    consultar(`send.${dominio}`, "TXT"),
    consultar(`send.${dominio}`, "MX"),
    buscarDmarc(dominio),
  ]);

  return [
    evaluar(
      { nombre: "DKIM", para: "Firma cada mail: prueba que salió de ustedes.", tipo: "TXT", host: `resend._domainkey.${dominio}` },
      dkim?.filter((v) => /(^|;)\s*p=[^;\s]/i.test(v)),
    ),
    evaluar(
      { nombre: "SPF", para: "Autoriza a Resend a mandar en nombre del dominio.", tipo: "TXT", host: `send.${dominio}` },
      spf?.filter((v) => /^v=spf1\b/i.test(v)),
    ),
    evaluar(
      { nombre: "MX de rebotes", para: "Le avisa a Resend cuando un mail no se pudo entregar.", tipo: "MX", host: `send.${dominio}` },
      mx,
      true,
    ),
    evaluarDmarc(dominio, dmarc),
  ];
}

type Base = Pick<Registro, "nombre" | "para" | "tipo" | "host">;

function evaluar(base: Base, valores: string[] | null | undefined, admiteVarios = false): Registro {
  const r = { ...base, valor: valores?.[0] ?? null, accion: null, sugerido: null };
  if (!valores) return { ...r, estado: "sin_respuesta" };
  if (valores.length === 0) return { ...r, estado: "falta", accion: COPIAR };
  if (valores.length > 1 && !admiteVarios) {
    return { ...r, estado: "mejorar", accion: `Hay ${valores.length} y tiene que haber uno solo. Dejá el que figura en Resend.` };
  }
  return { ...r, estado: "ok" };
}

function evaluarDmarc(dominio: string, hallado: { host: string; valores: string[] } | null): Registro {
  const base: Base = {
    nombre: "DMARC",
    para: "Dice qué hacer con los mails que se hacen pasar por el dominio.",
    tipo: "TXT",
    host: hallado?.host ?? `_dmarc.${dominio}`,
  };
  const r = evaluar(base, hallado?.valores);
  if (r.estado === "sin_respuesta") return r;

  const reportes = `rua=mailto:dmarc@${base.host.replace("_dmarc.", "")}`;
  if (r.estado === "falta") {
    return {
      ...r,
      accion: "Creá este registro. La casilla de los reportes tiene que existir.",
      sugerido: `v=DMARC1; p=none; ${reportes}`,
    };
  }
  if (r.estado === "mejorar") {
    return { ...r, accion: `Hay ${hallado?.valores.length} y tiene que haber uno solo: con más de uno se ignoran todos.` };
  }

  const valor = r.valor ?? "";
  const conReportes = /;\s*rua\s*=\s*mailto:/i.test(valor);
  if (!/;\s*p\s*=\s*(quarantine|reject)\b/i.test(valor)) {
    return conReportes
      ? {
          ...r,
          estado: "mejorar",
          accion: "Está, pero no bloquea a quien se haga pasar por ustedes. Si los reportes muestran que todo lo legítimo pasa, cambiá p=none por p=quarantine.",
        }
      : {
          ...r,
          estado: "mejorar",
          accion: "Está, pero no protege ni manda reportes. Editá el que ya existe, sin crear otro. La casilla de los reportes tiene que existir.",
          sugerido: `${valor.replace(/[;\s]+$/, "")}; ${reportes}`,
        };
  }
  return r;
}

/** Un subdominio sin DMARC propio hereda el del dominio de arriba. */
async function buscarDmarc(dominio: string): Promise<{ host: string; valores: string[] } | null> {
  const partes = dominio.split(".");
  for (let i = 0; i <= partes.length - 2; i++) {
    const host = `_dmarc.${partes.slice(i).join(".")}`;
    const valores = await consultar(host, "TXT");
    if (!valores) return null;
    const propios = valores.filter((v) => /^v=DMARC1\b/i.test(v));
    if (propios.length > 0) return { host, valores: propios };
  }
  return { host: `_dmarc.${dominio}`, valores: [] };
}

/** null = no se pudo consultar. Lista vacía = verificado que no hay. */
async function consultar(host: string, tipo: "TXT" | "MX"): Promise<string[] | null> {
  try {
    const respuesta = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(host)}&type=${tipo}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!respuesta.ok) return null;
    const datos = (await respuesta.json()) as { Status?: number; Answer?: Array<{ type: number; data: string }> };
    // 0 = respondió; 3 = el nombre no existe. Cualquier otro código es una falla.
    if (datos.Status !== 0 && datos.Status !== 3) return null;
    return (datos.Answer ?? [])
      .filter((r) => r.type === TIPO_DNS[tipo])
      .map((r) => r.data.replace(/"\s+"/g, "").replace(/^"|"$/g, "").trim());
  } catch {
    return null;
  }
}
