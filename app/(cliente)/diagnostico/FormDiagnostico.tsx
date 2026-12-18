"use client";

import { useRouter } from "next/navigation";
import { Fragment, useRef, useState } from "react";
import { Captcha, CLAVE_CAPTCHA } from "./Captcha";
import Caret from "./Caret";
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
} from "@/lib/diagnostico/perfil";
import {
  armarPayload,
  LARGOS,
  MAX_COMPETIDORES,
  normalizarRed,
  normalizarSitioCompetidor,
  normalizarWebsite,
  primerError,
  validarFormulario,
  validarPaso,
  type CamposFormulario,
  type ErroresFormulario,
  type Paso,
} from "@/lib/diagnostico/validacion";

/** Todo vacío salvo el email, que viene del pago: un valor precargado sería una trampa (se envía sin que nadie lo
 *  haya elegido). */
const CAMPOS_INICIALES: CamposFormulario = {
  name: "",
  website: "",
  red: "",
  vende: "",
  zona: "",
  provincia: "",
  facturacion: "",
  equipo: "",
  cierre: "",
  inversion: "",
  rol: "",
  contact_name: "",
  contact_email: "",
  whatsapp: "",
};

/** Error global del envío. `duplicado` se muestra distinto: no es un fallo,
 *  es que ese pago ya tiene su auditoría. */
type ErrorEnvio = { tipo: "duplicado" | "generico"; mensaje: string } | null;

const TITULOS: Record<Paso, { titulo: string; bajada: string }> = {
  1: {
    titulo: "Tu empresa",
    bajada: "Con esto sabemos qué mirar y contra quién compararte.",
  },
  2: {
    titulo: "Para que el informe sea más preciso",
    bajada: "Con esto comparamos tu empresa con otras de tu tamaño.",
  },
};

export default function FormDiagnostico({
  codigo,
  email,
  prueba = false,
}: {
  codigo: string;
  email: string;
  /** Recorrido de prueba: valida igual, pero no manda nada. */
  prueba?: boolean;
}) {
  const router = useRouter();
  const [paso, setPaso] = useState<Paso>(1);
  const [campos, setCampos] = useState<CamposFormulario>({ ...CAMPOS_INICIALES, contact_email: email });
  const [errores, setErrores] = useState<ErroresFormulario>({});
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<ErrorEnvio>(null);
  // Competidores: opcional y sin error propio, por eso va fuera de `campos`.
  const [competidores, setCompetidores] = useState<string[]>(() => Array(MAX_COMPETIDORES).fill(""));
  // Campo trampa: invisible para humanos, tentador para un bot que autocompleta
  // todo lo que parezca un input. Si viene con algo, el endpoint descarta.
  const [honeypot, setHoneypot] = useState("");
  const [captcha, setCaptcha] = useState("");
  // Cada comprobante sirve para un solo envío: subir esto pide otro.
  const [vueltaCaptcha, setVueltaCaptcha] = useState(0);
  const formulario = useRef<HTMLFormElement>(null);

  function actualizar<K extends keyof CamposFormulario>(campo: K, valor: string) {
    setCampos((previo) => ({ ...previo, [campo]: valor }));
    // Limpiamos el error del campo apenas lo tocan; se revalida en blur.
    setErrores((previo) => {
      if (!previo[campo]) return previo;
      const siguiente = { ...previo };
      delete siguiente[campo];
      return siguiente;
    });
  }

  function validarCampo(campo: keyof CamposFormulario) {
    const todos = validarFormulario(campos);
    setErrores((previo) => {
      const siguiente = { ...previo };
      if (todos[campo]) siguiente[campo] = todos[campo];
      else delete siguiente[campo];
      return siguiente;
    });
  }

  /** Lleva a lo primero que falta: con tantos campos, un error abajo del todo
   *  no se ve. Espera un cuadro por si hubo que cambiar de paso. */
  function mostrarErrores(encontrados: ErroresFormulario) {
    setErrores((previo) => ({ ...previo, ...encontrados }));
    const primero = primerError(encontrados);
    if (!primero) return;
    setPaso(primero.paso);
    requestAnimationFrame(() => {
      const control = formulario.current?.querySelector<HTMLElement>(`[name="${primero.campo}"]`);
      control?.focus({ preventScroll: true });
      (control?.closest("fieldset") ?? control)?.scrollIntoView({ block: "center" });
    });
  }

  /** Cambiar de paso no toca `campos`: lo cargado se conserva al ir y volver. */
  function irAPaso(destino: Paso) {
    setPaso(destino);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function siguiente() {
    const encontrados = validarPaso(1, campos);
    if (Object.keys(encontrados).length > 0) {
      mostrarErrores(encontrados);
      return;
    }
    irAPaso(2);
  }

  async function enviar() {
    setErrorEnvio(null);

    const encontrados = validarFormulario(campos);
    if (Object.keys(encontrados).length > 0) {
      mostrarErrores(encontrados);
      return;
    }
    if (CLAVE_CAPTCHA && !captcha) {
      setErrorEnvio({
        tipo: "generico",
        mensaje: "Falta la verificación de seguridad. Esperá unos segundos y probá de nuevo.",
      });
      return;
    }

    setEnviando(true);
    if (prueba) {
      router.push("/analizando/ejemplo");
      return;
    }
    try {
      const respuesta = await fetch("/api/diagnostics", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(armarPayload(campos, competidores, { honeypot, captcha, codigo })),
      });

      // El endpoint siempre responde JSON, pero un 500 de infra podría no hacerlo.
      const cuerpo = await respuesta.json().catch(() => null);

      if (respuesta.status === 201 && cuerpo?.diagnosticId) {
        const destino = cuerpo.token
          ? `/analizando/${cuerpo.diagnosticId}?t=${cuerpo.token}`
          : `/analizando/${cuerpo.diagnosticId}`;
        router.push(destino);
        return; // dejamos `enviando` en true: la navegación ya está en curso
      }

      if (respuesta.status === 409) {
        setErrorEnvio({
          tipo: "duplicado",
          mensaje: cuerpo?.error ?? "Este pago ya se usó para una auditoría.",
        });
      } else if ([400, 402, 403, 413, 503].includes(respuesta.status)) {
        setErrorEnvio({
          tipo: "generico",
          mensaje: cuerpo?.error ?? "Revisá los datos e intentá de nuevo.",
        });
      } else {
        setErrorEnvio({
          tipo: "generico",
          mensaje:
            "No pudimos generar tu diagnóstico. Probá de nuevo en un momento.",
        });
      }
    } catch {
      setErrorEnvio({
        tipo: "generico",
        mensaje: "No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.",
      });
    }
    setEnviando(false);
    setCaptcha("");
    setVueltaCaptcha((n) => n + 1);
  }

  /** Un solo submit para los dos pasos: así Enter en un input del paso 1
   *  avanza en vez de disparar el POST con la mitad de los datos. */
  function alEnviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    if (paso === 1) siguiente();
    else void enviar();
  }

  const { titulo, bajada } = TITULOS[paso];

  return (
    <div className="mx-auto w-full max-w-[600px] px-[clamp(18px,5vw,32px)] pt-12 pb-28">
      <Kicker>Paso {paso} de 2</Kicker>

      <Progreso paso={paso} />

      <h1 className="mt-1 font-display text-[1.55rem] font-semibold text-navy">
        {titulo}
      </h1>
      <p className="mt-2 text-tinta">{bajada}</p>

      <form ref={formulario} onSubmit={alEnviar} noValidate className="mt-8">
        {/* Un key por paso para que React no reuse nodos entre uno y otro.
            Sin keys, el botón "Volver" (type="button") se reciclaba como
            "Siguiente" (type="submit") dentro del mismo clic, y al terminar el
            clic el navegador ejecutaba el submit: volvía al paso 1 y avanzaba
            al 2 en el mismo instante. */}
        {paso === 1 ? (
          <Fragment key="paso-1">
            <Campo
              id="name"
              label="Nombre de la empresa"
              maxLength={LARGOS.name}
              placeholder="Ej. Constructora del Sur S.A."
              valor={campos.name}
              error={errores.name}
              onChange={(v) => actualizar("name", v)}
              onBlur={() => validarCampo("name")}
              autoComplete="organization"
            />

            <Campo
              id="website"
              label="Sitio web"
              hint="es lo que vamos a analizar"
              maxLength={LARGOS.website}
              placeholder="https://tuempresa.com"
              valor={campos.website}
              error={errores.website}
              onChange={(v) => actualizar("website", v)}
              onBlur={() => {
                // Le completamos el https:// para que vea lo que vamos a analizar.
                const normalizado = normalizarWebsite(campos.website);
                if (normalizado !== campos.website) {
                  setCampos((previo) => ({ ...previo, website: normalizado }));
                }
                validarCampo("website");
              }}
              inputMode="url"
              autoComplete="url"
            />

            <Campo
              id="red"
              label="Instagram u otra red principal"
              hint="opcional"
              placeholder="@tuempresa"
              maxLength={LARGOS.red}
              valor={campos.red}
              error={errores.red}
              onChange={(v) => actualizar("red", v)}
              onBlur={() => {
                setCampos((previo) => ({ ...previo, red: normalizarRed(previo.red) }));
                validarCampo("red");
              }}
              autoComplete="off"
            />

            <Opciones
              id="vende"
              label="¿Qué venden?"
              opciones={VENDE}
              valor={campos.vende}
              error={errores.vende}
              onChange={(v) => actualizar("vende", v)}
            />

            <Opciones
              id="zona"
              label="¿En qué zona venden?"
              opciones={ZONAS}
              valor={campos.zona}
              error={errores.zona}
              onChange={(v) => actualizar("zona", v)}
            />

            {campos.zona === OTRA_PROVINCIA && (
              <CampoSelect
                id="provincia"
                label="¿Cuál?"
                valor={campos.provincia}
                error={errores.provincia}
                onChange={(v) => actualizar("provincia", v)}
                onBlur={() => validarCampo("provincia")}
              >
                <option value="">Elegí la provincia…</option>
                {PROVINCIAS.map((provincia) => (
                  <option key={provincia} value={provincia}>
                    {provincia}
                  </option>
                ))}
              </CampoSelect>
            )}

            <Competidores valores={competidores} onChange={setCompetidores} />

            <div className="mt-8 flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-[11px] bg-[image:var(--grad)] px-[26px] py-3.5 text-[0.95rem] font-semibold text-white shadow-[0_6px_18px_rgba(181,12,197,.28)] transition hover:not-disabled:-translate-y-px disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
              >
                Siguiente <Flecha />
              </button>
            </div>
          </Fragment>
        ) : (
          <Fragment key="paso-2">
            <Opciones
              id="facturacion"
              label="Facturación mensual aproximada"
              opciones={FACTURACION}
              valor={campos.facturacion}
              error={errores.facturacion}
              onChange={(v) => actualizar("facturacion", v)}
            />
            <Opciones
              id="equipo"
              label="¿Tienen equipo comercial propio?"
              opciones={EQUIPO}
              valor={campos.equipo}
              error={errores.equipo}
              onChange={(v) => actualizar("equipo", v)}
            />
            <Opciones
              id="cierre"
              label="¿Cuánto tarda en cerrarse una venta?"
              opciones={CIERRE}
              valor={campos.cierre}
              error={errores.cierre}
              onChange={(v) => actualizar("cierre", v)}
            />
            <Opciones
              id="inversion"
              label="¿Cuánto invierten por mes en marketing?"
              hint="pauta + agencia"
              opciones={INVERSION}
              valor={campos.inversion}
              error={errores.inversion}
              onChange={(v) => actualizar("inversion", v)}
            />
            <Opciones
              id="rol"
              label="Tu rol"
              opciones={ROLES}
              valor={campos.rol}
              error={errores.rol}
              onChange={(v) => actualizar("rol", v)}
            />
            <Campo
              id="contact_name"
              label="Tu nombre"
              placeholder="Nombre y apellido"
              maxLength={LARGOS.contact_name}
              valor={campos.contact_name}
              error={errores.contact_name}
              onChange={(v) => actualizar("contact_name", v)}
              onBlur={() => validarCampo("contact_name")}
              autoComplete="name"
            />
            <Campo
              id="contact_email"
              label="Email"
              ayuda="Para avisarte cuando esté listo tu informe."
              maxLength={LARGOS.contact_email}
              placeholder="vos@tuempresa.com"
              valor={campos.contact_email}
              error={errores.contact_email}
              onChange={(v) => actualizar("contact_email", v)}
              onBlur={() => validarCampo("contact_email")}
              type="email"
              inputMode="email"
              autoComplete="email"
            />

            <Campo
              id="whatsapp"
              label="WhatsApp"
              hint="opcional"
              ayuda="Para que Qualita se pueda contactar con vos."
              placeholder="11 2345 6789"
              maxLength={LARGOS.whatsapp}
              valor={campos.whatsapp}
              error={errores.whatsapp}
              onChange={(v) => actualizar("whatsapp", v)}
              onBlur={() => validarCampo("whatsapp")}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
            />

            <Honeypot valor={honeypot} onChange={setHoneypot} />

            {CLAVE_CAPTCHA && (
              <Captcha
                key={vueltaCaptcha}
                onToken={setCaptcha}
                onFalla={() => {
                  setCaptcha("");
                  setErrorEnvio({
                    tipo: "generico",
                    mensaje:
                      "No cargó la verificación de seguridad. Si usás un bloqueador, pausalo y recargá la página.",
                  });
                }}
              />
            )}

            {errorEnvio && <AvisoError error={errorEnvio} />}

            <AvisoPrivacidad />

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => irAPaso(1)}
                disabled={enviando}
                className="inline-flex items-center justify-center gap-2 rounded-[11px] border-[1.5px] border-linea bg-white px-[18px] py-3.5 text-[0.95rem] font-semibold text-navy transition hover:not-disabled:border-tinta2 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Flecha atras /> Volver
              </button>
              <button
                type="submit"
                disabled={enviando}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-[11px] bg-[image:var(--grad)] px-[18px] py-3.5 text-[0.95rem] font-semibold text-white shadow-[0_6px_18px_rgba(181,12,197,.28)] transition hover:not-disabled:-translate-y-px disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
              >
                {enviando ? (
                  <>
                    <Spinner />
                    Generando tu diagnóstico…
                  </>
                ) : (
                  <>
                    Generar mi diagnóstico{" "}
                    <span className="font-display leading-none">✳</span>
                  </>
                )}
              </button>
            </div>
          </Fragment>
        )}

        <p className="mt-5 flex items-center gap-2 text-[0.82rem] text-tinta2">
          <Candado />
          {paso === 1
            ? "Analizamos información pública. No pedimos accesos ni contraseñas."
            : "Lo que facturan e invierten no aparece en el informe."}
        </p>
      </form>
    </div>
  );
}

/* ---------- piezas de UI ---------- */

/** Un grupo de opciones para elegir una sola. */
function Opciones({
  id,
  label,
  hint,
  opciones,
  valor,
  error,
  onChange,
}: {
  id: keyof CamposFormulario;
  label: string;
  hint?: string;
  opciones: readonly string[];
  valor: string;
  error?: string;
  onChange: (valor: string) => void;
}) {
  return (
    <fieldset className="mb-6" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-2.5 block text-[0.9rem] font-semibold text-navy">
        {label}{" "}
        {hint && <span className="text-[0.8rem] font-normal text-tinta2">{hint}</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {opciones.map((opcion) => {
          const activo = valor === opcion;
          return (
            <label
              key={opcion}
              className={`cursor-pointer rounded-full border-[1.5px] px-4 py-2.5 text-[0.88rem] transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-magenta/40 ${
                activo
                  ? "border-magenta bg-magenta/[.07] font-semibold text-magenta"
                  : error
                    ? "border-warn bg-white text-navy"
                    : "border-linea bg-white text-navy hover:border-tinta2"
              }`}
            >
              <input
                type="radio"
                name={id}
                value={opcion}
                checked={activo}
                onChange={() => onChange(opcion)}
                className="sr-only"
              />
              {opcion}
            </label>
          );
        })}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-2 text-[0.82rem] text-warn">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** Hasta MAX_COMPETIDORES, por nombre o por sitio. Es opcional y no valida
 *  nada: lo vacío o repetido lo descarta `armarPayload`. */
function Competidores({
  valores,
  onChange,
}: {
  valores: string[];
  onChange: (valores: string[]) => void;
}) {
  const cambiar = (indice: number, valor: string) =>
    onChange(valores.map((previo, i) => (i === indice ? valor : previo)));

  return (
    <fieldset className="mb-5">
      <legend className="mb-1 block text-[0.9rem] font-semibold text-navy">
        Tus 3 competidores principales{" "}
        <span className="text-[0.8rem] font-normal text-tinta2">nombre o sitio</span>
      </legend>
      <p id="competidores-ayuda" className="mb-2.5 text-[0.82rem] text-tinta2">
        Si no los tenés claros, dejalo vacío y los buscamos nosotros.
      </p>
      <div className="flex flex-col gap-2.5">
        {valores.map((valor, indice) => (
          <input
            key={indice}
            type="text"
            value={valor}
            maxLength={LARGOS.competidor}
            onChange={(e) => cambiar(indice, e.target.value)}
            onBlur={() => cambiar(indice, normalizarSitioCompetidor(valor))}
            placeholder={`Competidor ${indice + 1}`}
            aria-label={`Competidor ${indice + 1}`}
            aria-describedby="competidores-ayuda"
            autoComplete="off"
            className="w-full rounded-[12px] border-[1.5px] border-linea bg-white px-4 py-3.5 text-base text-navy transition outline-none placeholder:text-tinta2 focus:border-magenta focus:shadow-[0_0_0_4px_rgba(181,12,197,.1)]"
          />
        ))}
      </div>
    </fieldset>
  );
}

/** Aviso de privacidad (Ley 25.326, art. 6: informar para qué se piden los
 *  datos, quién los guarda y cómo ejercer los derechos). Va justo antes del
 *  envío, que es cuando se entregan el nombre, el email y el WhatsApp.
 *
 *  Todo lo que dice tiene que seguir siendo cierto: a Claude le llegan los
 *  datos de la EMPRESA, incluidos los rangos que declara, y los hechos del
 *  sitio (lib/analysis/prompt.ts), nunca el nombre, el email, el WhatsApp ni el rol; el
 *  email solo sale hacia el proveedor de mails para mandar el informe. Si eso
 *  cambia, este texto cambia. */
function AvisoPrivacidad() {
  return (
    <div className="mt-6 text-[0.8rem] leading-relaxed text-tinta2">
      <p>
        Al generar el diagnóstico aceptás que Qualita Studio use tu nombre, tu email y tu WhatsApp para
        mandarte el informe y contactarte sobre él. No los compartimos con terceros para otros
        fines.
      </p>
      <details className="group mt-1.5">
        <summary className="cursor-pointer font-semibold text-navy underline underline-offset-2 marker:content-none hover:text-magenta">
          Cómo usamos tus datos
        </summary>
        <div className="mt-2 space-y-2 rounded-[11px] border border-linea bg-bg p-3.5">
          <p>
            <b className="font-semibold text-navy">Quién es responsable:</b> Qualita Studio, que
            guarda los datos que cargás en este formulario.
          </p>
          <p>
            <b className="font-semibold text-navy">Para qué:</b> generar el diagnóstico de tu
            sitio, mandarte el link al informe y, si corresponde, contactarte para repasarlo.
          </p>
          <p>
            <b className="font-semibold text-navy">Con quién se procesan:</b> los datos de la
            empresa, incluidos los rangos de facturación e inversión, y los de su sitio pasan por
            las herramientas con las que hacemos el análisis. La facturación y la inversión no se
            escriben en el informe. Tu nombre, tu email, tu WhatsApp y tu rol se guardan en nuestra base de
            datos y no pasan por el análisis. No los vendemos ni los cedemos.
          </p>
          <p>
            <b className="font-semibold text-navy">Seguridad:</b> para frenar envíos automáticos
            guardamos por 48 horas un código que sale de tu conexión, sin tu dirección IP{CLAVE_CAPTCHA ? ", y usamos la verificación de Cloudflare" : ""}.
          </p>
          <p>
            <b className="font-semibold text-navy">Tus derechos:</b> podés pedir ver, corregir o
            borrar tus datos escribiendo a{" "}
            <a href="mailto:hola@qualita.studio" className="font-semibold text-navy underline underline-offset-2">
              hola@qualita.studio
            </a>
            .
          </p>
          <p>
            El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a
            los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se
            acredite un interés legítimo al efecto, conforme lo establecido en el artículo 14,
            inciso 3 de la Ley N° 25.326. La Agencia de Acceso a la Información Pública, en su
            carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las
            denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por
            incumplimiento de las normas vigentes en materia de protección de datos personales.
          </p>
        </div>
      </details>
    </div>
  );
}

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-[0.7rem] font-bold tracking-[0.2em] text-magenta uppercase">
      <span className="h-0.5 w-5 flex-none rounded-sm bg-coral" />
      {children}
    </span>
  );
}

/** Barra de progreso del mockup: un segmento por paso, gradiente en los hechos. */
function Progreso({ paso }: { paso: Paso }) {
  return (
    <div
      className="mt-4 mb-6 flex gap-2"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={2}
      aria-valuenow={paso}
      aria-label={`Paso ${paso} de 2`}
    >
      {([1, 2] as const).map((n) => (
        <span
          key={n}
          className={`h-1.5 flex-1 rounded-md transition-colors ${
            n <= paso ? "bg-[image:var(--grad)]" : "bg-linea"
          }`}
        />
      ))}
    </div>
  );
}

/** Campo trampa. Lo escondemos con CSS (fuera de pantalla) y no con
 *  `type=hidden` ni `display:none`: los bots suelen saltear esos dos. Un humano
 *  no lo ve ni lo alcanza con el tab, así que si llega con contenido es un bot. */
function Honeypot({
  valor,
  onChange,
}: {
  valor: string;
  onChange: (valor: string) => void;
}) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label htmlFor="company_website_url">No completes este campo</label>
      <input
        id="company_website_url"
        name="company_website_url"
        type="text"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
      />
    </div>
  );
}

type CampoProps = {
  id: keyof CamposFormulario;
  label: string;
  hint?: string;
  placeholder?: string;
  valor: string;
  error?: string;
  onChange: (valor: string) => void;
  onBlur: () => void;
  type?: string;
  /** Va abajo del título y se lee junto con el campo. */
  ayuda?: string;
  maxLength?: number;
  inputMode?: "url" | "email" | "tel";
  autoComplete?: string;
};

function Campo({
  id,
  label,
  hint,
  placeholder,
  valor,
  error,
  onChange,
  onBlur,
  type = "text",
  ayuda,
  maxLength,
  inputMode,
  autoComplete,
}: CampoProps) {
  return (
    <div className="mb-5">
      <label htmlFor={id} className="mb-2 block text-[0.9rem] font-semibold text-navy">
        {label}{" "}
        {hint && <span className="text-[0.8rem] font-normal text-tinta2">{hint}</span>}
      </label>
      {ayuda && (
        <p id={`${id}-ayuda`} className="-mt-1 mb-2 text-[0.82rem] text-tinta2">
          {ayuda}
        </p>
      )}
      <input
        id={id}
        name={id}
        type={type}
        maxLength={maxLength}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={[ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(" ") || undefined}
        className={`w-full rounded-[12px] border-[1.5px] bg-white px-4 py-3.5 text-base text-navy transition outline-none placeholder:text-tinta2 ${
          error
            ? "border-warn focus:shadow-[0_0_0_4px_rgba(224,73,47,.12)]"
            : "border-linea focus:border-magenta focus:shadow-[0_0_0_4px_rgba(181,12,197,.1)]"
        }`}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-[0.82rem] text-warn">
          {error}
        </p>
      )}
    </div>
  );
}

function CampoSelect({
  id,
  label,
  valor,
  error,
  onChange,
  onBlur,
  children,
}: {
  id: string;
  label: string;
  valor: string;
  error?: string;
  onChange: (valor: string) => void;
  onBlur: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-5">
      <label htmlFor={id} className="mb-2 block text-[0.9rem] font-semibold text-navy">
        {label}
      </label>
      {/* `relative` + `pr-10` + `appearance-none`: la flecha nativa quedaba
          pegada al borde y desalineada con la del combo de localidad, que está
          al lado. Ver Caret. */}
      <div className="relative">
        <select
          id={id}
          name={id}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full appearance-none rounded-[12px] border-[1.5px] bg-white px-4 py-3.5 pr-10 text-base text-navy transition outline-none ${
            error
              ? "border-warn focus:shadow-[0_0_0_4px_rgba(224,73,47,.12)]"
              : "border-linea focus:border-magenta focus:shadow-[0_0_0_4px_rgba(181,12,197,.1)]"
          }`}
        >
          {children}
        </select>
        <Caret />
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-[0.82rem] text-warn">
          {error}
        </p>
      )}
    </div>
  );
}

function AvisoError({ error }: { error: NonNullable<ErrorEnvio> }) {
  const duplicado = error.tipo === "duplicado";
  return (
    <div
      role="alert"
      className={`mt-6 rounded-[12px] border p-4 ${
        duplicado ? "border-[#e5d0f0] bg-[#f6eafd]" : "border-[#f5cfc6] bg-warnbg"
      }`}
    >
      <p
        className={`text-[0.9rem] font-semibold ${
          duplicado ? "text-magenta" : "text-warn"
        }`}
      >
        {error.mensaje}
      </p>
      {duplicado && (
        <p className="mt-1.5 text-[0.85rem] text-tinta">
          Si no encontrás el informe en tu casilla, escribinos a{" "}
          <a
            href="mailto:hola@qualita.studio"
            className="font-semibold text-navy underline underline-offset-2"
          >
            hola@qualita.studio
          </a>{" "}
          y te lo reenviamos.
        </p>
      )}
    </div>
  );
}

function Flecha({ atras = false }: { atras?: boolean }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`flex-none ${atras ? "rotate-180" : ""}`}
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 flex-none animate-spin rounded-full border-2 border-white/40 border-t-transparent"
    />
  );
}

function Candado() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="flex-none"
      aria-hidden="true"
    >
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
