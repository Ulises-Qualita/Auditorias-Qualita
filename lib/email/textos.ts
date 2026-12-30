/** Los textos de los mails que se pueden editar en /app/mails, y la firma.
 *  Sin nada de servidor: el editor arma la vista previa con esto mismo.
 *
 *  Formato: una línea en blanco separa párrafos, **así** va en negrita y las
 *  líneas que empiezan con "1. " forman una lista. No acepta HTML. */

export const TIPOS_EDITABLES = ["pago", "informe"] as const;
export type TipoEditable = (typeof TIPOS_EDITABLES)[number];

export type TextosMail = {
  asunto: string;
  titulo: string;
  /** Antes del botón. */
  antes: string;
  boton: string;
  /** Después del botón. */
  despues: string;
};

export type Firma = {
  nombre: string;
  detalle: string;
  email: string;
  web: string;
  /** Vacía = no sale el ícono. */
  instagram: string;
  linkedin: string;
  youtube: string;
};

/** Lo que cada mail completa solo. */
export const VARIABLES: Record<TipoEditable, Record<string, string>> = {
  pago: { monto: "lo que pagó" },
  informe: { nombre: "el nombre de pila del contacto", empresa: "el nombre de la empresa" },
};

export const LARGO_TEXTOS: Record<keyof TextosMail, number> = {
  asunto: 120,
  titulo: 120,
  antes: 2000,
  boton: 40,
  despues: 3000,
};
export const LARGO_FIRMA = 200;

export const TEXTOS_ORIGINALES: Record<TipoEditable, TextosMail> = {
  pago: {
    asunto: "Recibimos tu pago: falta un paso para tu auditoría",
    titulo: "Recibimos tu pago. Ahora contanos de tu empresa.",
    antes: `Hola, gracias por confiar en nosotros. Ya se acreditó tu pago de {monto} por la auditoría digital.

Para arrancar necesitamos algunos datos de tu empresa. Son dos pantallas cortas.`,
    boton: "Completar los datos",
    despues: `1. **Completás los datos.** Tu sitio web, tu rubro y a quién le vendés.
2. **Hacemos la auditoría.** Suele tardar entre 10 y 15 minutos. No hace falta que esperes con la página abierta.
3. **Te llega el informe.** Te mandamos el link por mail, a la dirección que pongas en el formulario.

El link es personal y sirve para una sola auditoría. Si ya cargaste los datos, no tenés que hacer nada más.

¿Alguna duda? Respondé este mail y te ayudamos.`,
  },
  informe: {
    asunto: "La auditoría digital de {empresa} está lista",
    titulo: "Ya podés ver la auditoría de {empresa}",
    antes: "Hola {nombre}, terminamos de analizar la presencia digital de {empresa}.",
    boton: "Ver el informe completo",
    despues: `En el informe vas a encontrar cómo está cada canal, dónde se pueden estar perdiendo consultas y por dónde conviene empezar.

Podés compartirlo con tu equipo: se abre con el link, sin clave. Por eso, mandáselo solo a quien quieras que lo vea.

¿Querés que lo repasemos juntos? Respondé este mail y coordinamos una llamada.`,
  },
};

export const FIRMA_ORIGINAL: Firma = {
  nombre: "Qualita Studio",
  detalle: "Agencia de marketing",
  email: "hola@qualita.studio",
  web: "https://qualita.studio",
  instagram: "https://www.instagram.com/qualita.studio",
  linkedin: "https://www.linkedin.com/company/qualita-marketing/",
  youtube: "",
};

/** Completa las variables. Sin valor (un contacto sin nombre) se va también
 *  el espacio de adelante: "Hola {nombre}," queda "Hola,". */
export function completar(texto: string, valores: Record<string, string | null>): string {
  return texto.replace(/( ?)\{(\w+)\}/g, (_todo, espacio: string, variable: string) => {
    const valor = valores[variable]?.replace(/\s+/g, " ").trim();
    return valor ? espacio + valor : "";
  });
}

const NOMBRE_CAMPO: Record<keyof TextosMail, string> = {
  asunto: "el asunto",
  titulo: "el título",
  antes: "el texto antes del botón",
  boton: "el botón",
  despues: "el texto después del botón",
};

const comoObjeto = (x: unknown) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {});

type Validado<T> = { ok: true; valor: T } | { ok: false; error: string };

export function validarTextos(tipo: TipoEditable, entrada: unknown): Validado<TextosMail> {
  const datos = comoObjeto(entrada);
  const valor = {} as TextosMail;
  for (const campo of Object.keys(LARGO_TEXTOS) as (keyof TextosMail)[]) {
    const crudo = datos[campo];
    const nombre = NOMBRE_CAMPO[campo];
    if (typeof crudo !== "string") return { ok: false, error: `Falta ${nombre}.` };
    const largo = campo === "antes" || campo === "despues";
    const texto = (largo ? crudo.replace(/\r\n?/g, "\n") : crudo.replace(/\s+/g, " ")).trim();
    // El único que puede quedar vacío es el de después del botón.
    if (!texto && campo !== "despues") return { ok: false, error: `Falta ${nombre}.` };
    if (texto.length > LARGO_TEXTOS[campo]) {
      return { ok: false, error: `Es muy largo ${nombre}: el máximo es ${LARGO_TEXTOS[campo]} caracteres.` };
    }
    for (const [, variable] of texto.matchAll(/\{([^{}]*)\}/g)) {
      if (!Object.hasOwn(VARIABLES[tipo], variable)) {
        const validas = Object.keys(VARIABLES[tipo]).map((v) => `{${v}}`).join(" y ");
        return { ok: false, error: `En ${nombre}, {${variable}} no existe. Este mail usa ${validas}.` };
      }
    }
    valor[campo] = texto;
  }
  return { ok: true, valor };
}

export function validarFirma(entrada: unknown): Validado<Firma> {
  const datos = comoObjeto(entrada);
  const valor = {} as Firma;
  for (const campo of Object.keys(FIRMA_ORIGINAL) as (keyof Firma)[]) {
    const crudo = datos[campo];
    if (typeof crudo !== "string") return { ok: false, error: "Falta un dato de la firma." };
    valor[campo] = crudo.replace(/\s+/g, " ").trim();
    if (valor[campo].length > LARGO_FIRMA) return { ok: false, error: "Hay un dato de la firma demasiado largo." };
  }
  if (!valor.nombre) return { ok: false, error: "Falta el nombre de la firma." };
  if (valor.email && !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(valor.email)) {
    return { ok: false, error: "El email de la firma no es válido." };
  }
  for (const campo of ["web", "instagram", "linkedin", "youtube"] as const) {
    if (valor[campo] && !esHttps(valor[campo])) {
      return { ok: false, error: `El link de ${campo} tiene que ser una dirección completa, con https://` };
    }
  }
  return { ok: true, valor };
}

function esHttps(texto: string): boolean {
  try {
    return new URL(texto).protocol === "https:";
  } catch {
    return false;
  }
}
