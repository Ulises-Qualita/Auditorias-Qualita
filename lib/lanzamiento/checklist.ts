import type { CuentaMP, OrigenMP } from "@/lib/pagos/credenciales";
import type { Lectura } from "@/lib/consola/proveedores";

/** Lo que falta para abrir el producto al público.
 *
 *  `evaluar` es pura (se prueba sin red): recibe lo que se pudo comprobar y
 *  devuelve la lista. Lo que el código no puede comprobar (saldo de Anthropic,
 *  lo legal, el dominio) va como "manual" y se tilda a mano en la consola. */

export type EstadoItem = "ok" | "falta" | "aviso" | "manual";

export type ItemLanzamiento = {
  id: string;
  grupo: "Cobros" | "Análisis" | "Sitio y mails" | "Legal y negocio";
  titulo: string;
  detalle: string;
  estado: EstadoItem;
  /** Con esto en "falta" no se puede abrir: la compra o la entrega no andarían. */
  bloquea?: boolean;
  /** Solo los manuales: ya se tildó. */
  hecho?: boolean;
  enlace?: { href: string; texto: string; externo?: boolean };
};

export type EntradaLanzamiento = {
  produccion: boolean;
  appUrl: string | null;
  /** Dónde va el webhook: el dominio desde el que se abre la consola. */
  baseAviso: string;
  mp: {
    origen: OrigenMP;
    hayToken: boolean;
    hayAvisos: boolean;
    ilegible: boolean;
    /** Lo que contestó Mercado Pago al preguntarle de quién es la clave. */
    cuenta: CuentaMP | "rechazada" | null;
  };
  analisis: { live: boolean; claveAnthropic: boolean; modelo: string | null; topeUsd: number };
  proveedores: { SerpApi: Lectura; Apify: Lectura };
  /** Búsquedas de SerpApi que puede gastar una auditoría como máximo. */
  serpPorAuditoria: number;
  pagespeed: boolean;
  mail: { resend: boolean; remitente: boolean };
  inngest: boolean;
  tablas: { pagos: boolean; secretos: boolean };
  precio: string;
  hechos: string[];
};

/** Hasta este cupo, el plan es el gratis (SerpApi da 250 búsquedas; Apify, USD 5). */
const SERP_GRATIS = 250;
const APIFY_GRATIS = 5;

export const MANUALES: Array<Omit<ItemLanzamiento, "estado" | "hecho">> = [
  {
    id: "anthropic_saldo",
    grupo: "Análisis",
    titulo: "Crédito cargado en Anthropic",
    detalle:
      "La API no informa el saldo. Cada auditoría hoy cuesta entre USD 2 y 3; conviene activar la recarga automática o dejar saldo para varias semanas.",
    enlace: { href: "https://console.anthropic.com/settings/billing", texto: "Abrir facturación de Anthropic", externo: true },
  },
  {
    id: "dominio",
    grupo: "Sitio y mails",
    titulo: "Dominio apuntando a Vercel",
    detalle: "El dominio público configurado en Vercel, con https, y APP_URL apuntando a esa misma dirección.",
  },
  {
    id: "prueba_real",
    grupo: "Cobros",
    titulo: "Una compra real de punta a punta",
    detalle:
      "Con la venta todavía cerrada: habilitar la compra de prueba en Pagos, pagar en /pagar con la sesión de la consola abierta, recibir el mail, completar el formulario y ver llegar el informe. Después, apagarla.",
    enlace: { href: "/app/pagos", texto: "Ir a Pagos" },
  },
  {
    id: "precio",
    grupo: "Legal y negocio",
    titulo: "Precio anterior y cuotas confirmados",
    detalle:
      "La página muestra $150.000 tachado y 3 cuotas sin interés. Confirmar que ese precio se cobró de verdad y que la cuenta de Mercado Pago ofrece esas cuotas. Se cambian en lib/pagos/precio.ts.",
  },
  {
    id: "terminos",
    grupo: "Legal y negocio",
    titulo: "Términos y condiciones y política de privacidad",
    detalle: 
      "Están en /terminos y /privacidad. Falta cargar razón social, CUIT y domicilio en lib/legal/titular.ts y que un abogado revise los textos, incluida la inscripción de la base de datos ante la AAIP.",
  },
  {
    id: "arrepentimiento",
    grupo: "Legal y negocio",
    titulo: "Botón de arrepentimiento",
    detalle:
      "En Argentina, quien vende online a consumidores tiene que mostrar un link visible para revocar la compra (Disposición 954/2025, que reemplazó a la Res. 424/2020). Hoy el sitio no lo menciona. Confirmalo con el contador o el abogado.",
  },
  {
    id: "facturacion",
    grupo: "Legal y negocio",
    titulo: "Cómo se factura cada venta",
    detalle: "La app no emite factura. Definir quién la hace en ARCA y con qué datos (el mail del pago está en la tabla pagos).",
  },
];

export function evaluar(e: EntradaLanzamiento): ItemLanzamiento[] {
  const items: ItemLanzamiento[] = [];
  const config = { href: "/app/pagos", texto: "Ir a Pagos" };

  // ── Cobros
  const { mp } = e;
  const cuenta = mp.cuenta && mp.cuenta !== "rechazada" ? mp.cuenta : null;
  items.push({
    id: "mp_cuenta",
    grupo: "Cobros",
    titulo: "Cuenta de Mercado Pago que cobra",
    bloquea: true,
    enlace: config,
    ...(mp.ilegible && !mp.hayToken
      ? { estado: "falta", detalle: "Hay una cuenta guardada que ya no se puede leer (cambió la clave de Supabase). Volvé a cargarla." }
      : !mp.hayToken
        ? { estado: "falta", detalle: "No hay ninguna cargada: nadie puede pagar." }
        : mp.cuenta === "rechazada"
          ? { estado: "falta", detalle: "Mercado Pago rechazó la clave cargada. Cargá un Access Token vigente." }
          : !cuenta
            ? { estado: "aviso", detalle: "Hay una clave cargada, pero Mercado Pago no contestó para confirmar de quién es." }
            : cuenta.prueba
              ? { estado: "falta", detalle: `Es una credencial de prueba (${nombreCuenta(cuenta)}): no cobra de verdad. Cargá la de producción.` }
              : cuenta.site_id && cuenta.site_id !== "MLA"
                ? { estado: "falta", detalle: `La cuenta ${nombreCuenta(cuenta)} no es de Argentina: el cobro es en pesos.` }
                : {
                    estado: "ok",
                    detalle: `Cobra ${nombreCuenta(cuenta)}${mp.origen === "entorno" ? ", tomada de MERCADOPAGO_ACCESS_TOKEN" : ""}.`,
                  }),
  });
  const urlAviso = `${e.baseAviso}/api/pagos/aviso`;
  items.push({
    id: "mp_avisos",
    grupo: "Cobros",
    titulo: "Avisos de pago (webhook) de Mercado Pago",
    bloquea: true,
    enlace: config,
    estado: mp.hayAvisos ? "ok" : "falta",
    detalle: mp.hayAvisos
      ? `Clave secreta cargada. En el panel de Mercado Pago, el webhook del evento "Pagos" tiene que apuntar a ${urlAviso}.`
      : `Sin la clave secreta de los avisos, un pago no se acredita solo. En Mercado Pago: Tus integraciones → Webhooks → ${urlAviso}, evento "Pagos", y copiar la clave secreta.`,
  });
  items.push({
    id: "pagos_tabla",
    grupo: "Cobros",
    titulo: "Tablas de pagos y de claves en Supabase",
    bloquea: true,
    estado: e.tablas.pagos && e.tablas.secretos ? "ok" : "falta",
    detalle:
      e.tablas.pagos && e.tablas.secretos
        ? `Están las dos. Precio de venta: ${e.precio} (lib/pagos/precio.ts).`
        : [!e.tablas.pagos && "Falta correr docs/migracion-pagos.sql.", !e.tablas.secretos && "Falta correr docs/migracion-lanzamiento.sql."]
            .filter(Boolean)
            .join(" "),
  });

  // ── Análisis
  items.push({
    id: "anthropic",
    grupo: "Análisis",
    titulo: "Claude en modo real",
    bloquea: true,
    estado: e.analisis.live && e.analisis.claveAnthropic && e.analisis.modelo ? "ok" : "falta",
    detalle: !e.analisis.claveAnthropic
      ? "Falta ANTHROPIC_API_KEY."
      : !e.analisis.live
        ? "ANALYSIS_MODE no está en live: las auditorías salen de ejemplo, sin Claude."
        : !e.analisis.modelo
          ? "No hay modelo elegido (Configuración o ANTHROPIC_MODEL)."
          : `Usa ${e.analisis.modelo}, con un tope de USD ${e.analisis.topeUsd} por auditoría.`,
  });
  items.push(proveedor("SerpApi", e.proveedores.SerpApi, e.serpPorAuditoria));
  items.push(proveedor("Apify", e.proveedores.Apify, e.serpPorAuditoria));
  items.push({
    id: "pagespeed",
    grupo: "Análisis",
    titulo: "Clave de PageSpeed",
    estado: e.pagespeed ? "ok" : "aviso",
    detalle: e.pagespeed
      ? "Cargada (es gratis)."
      : "Sin PAGESPEED_API_KEY, Google limita las consultas y la velocidad del sitio puede quedar sin medir.",
  });

  // ── Sitio y mails
  const urlPublica = !!e.appUrl && e.appUrl.startsWith("https://") && !/localhost|127\.0\.0\.1/.test(e.appUrl);
  items.push({
    id: "app_url",
    grupo: "Sitio y mails",
    titulo: "Dirección pública (APP_URL)",
    bloquea: true,
    estado: urlPublica ? "ok" : "falta",
    detalle: urlPublica
      ? `${e.appUrl}`
      : `Hoy es ${e.appUrl ?? "nada"}. Tiene que ser la dirección pública con https: la usan los links de los mails y la vuelta desde Mercado Pago.`,
  });
  const mail = e.mail.resend && e.mail.remitente;
  items.push({
    id: "mail",
    grupo: "Sitio y mails",
    titulo: "Mails (Resend)",
    bloquea: true,
    estado: mail ? "ok" : "falta",
    detalle: mail
      ? "Cargado. Revisá en Prueba de mails que el dominio esté verificado: sin eso los mails van a spam o no salen."
      : "Faltan RESEND_API_KEY o EMAIL_FROM: el cliente no recibiría el link al formulario ni el informe.",
    enlace: { href: "/app/mails", texto: "Prueba de mails" },
  });
  items.push({
    id: "inngest",
    grupo: "Sitio y mails",
    titulo: "Inngest (el análisis en segundo plano)",
    bloquea: e.produccion,
    estado: e.inngest ? "ok" : e.produccion ? "falta" : "aviso",
    detalle: e.inngest
      ? "Claves cargadas."
      : e.produccion
        ? "Faltan INNGEST_EVENT_KEY e INNGEST_SIGNING_KEY: las auditorías quedarían en espera para siempre."
        : "En local no hacen falta. En Vercel, instalar la integración de Inngest (carga INNGEST_EVENT_KEY e INNGEST_SIGNING_KEY).",
  });
  for (const m of MANUALES) {
    const hecho = e.hechos.includes(m.id);
    items.push({ ...m, estado: hecho ? "ok" : "manual", hecho });
  }
  return items;
}

function proveedor(nombre: "SerpApi" | "Apify", lectura: Lectura, serpPorAuditoria: number): ItemLanzamiento {
  const base = {
    id: nombre.toLowerCase(),
    grupo: "Análisis" as const,
    titulo: nombre === "SerpApi" ? "SerpApi (anuncios de Google y ficha)" : "Apify (anuncios de Meta)",
    enlace: {
      href: nombre === "SerpApi" ? "https://serpapi.com/pricing" : "https://console.apify.com/billing",
      texto: nombre === "SerpApi" ? "Planes de SerpApi" : "Facturación de Apify",
      externo: true,
    },
  };
  const sinEsto =
    nombre === "SerpApi"
      ? "los anuncios de Google y la ficha salen “a validar”"
      : "los anuncios de Meta salen “a validar”";
  if (lectura === "sin_clave") return { ...base, estado: "falta", detalle: `Sin clave: ${sinEsto}.` };
  if (lectura === "clave") return { ...base, estado: "falta", detalle: `Rechazó la clave: ${sinEsto}.` };
  if (lectura === null) return { ...base, estado: "aviso", detalle: "No contestó: no se pudo ver el plan." };

  if (lectura.unidad === "busquedas") {
    const alcanza = Math.floor(lectura.queda / serpPorAuditoria);
    const gratis = lectura.total <= SERP_GRATIS;
    return {
      ...base,
      estado: gratis ? "aviso" : "ok",
      detalle: `${gratis ? "Plan gratis" : "Plan pago"}: ${lectura.total.toLocaleString("es-AR")} búsquedas por mes, quedan ${lectura.queda.toLocaleString("es-AR")}. Una auditoría usa hasta ${serpPorAuditoria}: alcanza para unas ${alcanza} más este mes.${gratis ? ` Sin cupo, ${sinEsto}.` : ""}`,
    };
  }
  const gratis = lectura.total <= APIFY_GRATIS;
  const usd = (n: number) => n.toFixed(2).replace(".", ",");
  return {
    ...base,
    estado: gratis ? "aviso" : "ok",
    detalle: `${gratis ? "Plan gratis" : "Plan pago"}: USD ${usd(lectura.total)} por mes, quedan USD ${usd(lectura.queda)}.${gratis ? ` Sin cupo, ${sinEsto}.` : ""}`,
  };
}

const nombreCuenta = (c: CuentaMP) => [c.nickname, c.email].filter(Boolean).join(" · ") || `la cuenta ${c.id}`;

/** Lo que impide abrir. */
export const bloqueantes = (items: ItemLanzamiento[]) => items.filter((i) => i.bloquea && i.estado === "falta");
