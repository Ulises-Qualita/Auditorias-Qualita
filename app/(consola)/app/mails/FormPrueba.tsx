"use client";

import { useState, useTransition } from "react";

import { armarEjemplo, type DatosDeEjemplo, type TipoMail } from "@/lib/email/contenidos";
import {
  FIRMA_ORIGINAL,
  LARGO_FIRMA,
  LARGO_TEXTOS,
  TEXTOS_ORIGINALES,
  VARIABLES,
  validarFirma,
  validarTextos,
  type Firma,
  type TextosMail,
  type TipoEditable,
} from "@/lib/email/textos";
import { enviarPrueba, guardarFirma, guardarTextos } from "./actions";

const MAILS: Array<{ tipo: TipoMail; nombre: string; cuando: string }> = [
  { tipo: "pago", nombre: "Pago recibido", cuando: "Al cliente, cuando se acredita el pago. Lleva el link al formulario." },
  { tipo: "informe", nombre: "Informe listo", cuando: "Al cliente, cuando termina la auditoría. Lleva el link al informe." },
  { tipo: "aviso", nombre: "Aviso al equipo", cuando: "A Qualita, cuando algo necesita que lo resuelva una persona." },
];

const CAMPOS_TEXTO: Array<{ campo: keyof TextosMail; label: string; filas?: number }> = [
  { campo: "asunto", label: "Asunto" },
  { campo: "titulo", label: "Título" },
  { campo: "antes", label: "Texto antes del botón", filas: 6 },
  { campo: "boton", label: "Botón" },
  { campo: "despues", label: "Texto después del botón", filas: 11 },
];

const CAMPOS_FIRMA: Array<{ campo: keyof Firma; label: string }> = [
  { campo: "nombre", label: "Nombre" },
  { campo: "detalle", label: "Detalle" },
  { campo: "email", label: "Email" },
  { campo: "web", label: "Sitio web" },
  { campo: "instagram", label: "Instagram" },
  { campo: "linkedin", label: "LinkedIn" },
  { campo: "youtube", label: "YouTube" },
];

const CAMPO =
  "w-full rounded-campo border border-linea bg-white px-3 py-2.5 text-[0.88rem] text-navy outline-none focus-visible:border-navy focus-visible:ring-2 focus-visible:ring-magenta/30 disabled:opacity-60";
const LABEL = "mb-1.5 block text-[0.8rem] font-semibold text-navy";
const PRIMARIO =
  "rounded-full bg-[image:var(--grad)] px-5 py-2.5 text-[0.88rem] font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-45";
const SECUNDARIO =
  "rounded-full border border-linea bg-white px-5 py-2.5 text-[0.88rem] font-semibold text-navy transition hover:border-tinta2 disabled:cursor-not-allowed disabled:opacity-45";

const iguales = (a: object, b: object) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

type Aviso = { ok: boolean; texto: string };

export function FormPrueba({
  datos,
  textosGuardados,
  firmaGuardada,
  sugerido,
  remitente,
  imagenesVisibles,
  deshabilitado,
}: {
  datos: DatosDeEjemplo;
  textosGuardados: Record<TipoEditable, TextosMail>;
  firmaGuardada: Firma;
  sugerido: string;
  remitente: string;
  /** Con APP_URL en localhost, quien recibe el mail no puede bajar la firma. */
  imagenesVisibles: boolean;
  deshabilitado: boolean;
}) {
  const [tipo, setTipo] = useState<TipoMail>("pago");
  const [solapa, setSolapa] = useState<"textos" | "firma">("textos");
  const [textos, setTextos] = useState(textosGuardados);
  const [firma, setFirma] = useState(firmaGuardada);
  const [email, setEmail] = useState(sugerido);
  const [ancho, setAncho] = useState<"compu" | "celular">("compu");
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [guardando, startGuardar] = useTransition();
  const [enviando, startEnviar] = useTransition();
  const ocupado = guardando || enviando;

  const enFirma = solapa === "firma";
  const editable = tipo === "aviso" ? null : tipo;
  // En la vista previa las imágenes salen de esta misma página.
  const mail = armarEjemplo(tipo, datos, { textos, firma, base: "" });

  const cambioTextos = (t: TipoEditable) => !iguales(textos[t], textosGuardados[t]);
  const cambioFirma = !iguales(firma, firmaGuardada);
  const hayCambios = enFirma ? cambioFirma : editable !== null && cambioTextos(editable);
  const esOriginal = enFirma
    ? iguales(firma, FIRMA_ORIGINAL)
    : editable !== null && iguales(textos[editable], TEXTOS_ORIGINALES[editable]);

  function guardar() {
    setAvisos([]);
    // Queda en pantalla lo mismo que se guarda (sin espacios de más).
    const limpia = enFirma ? validarFirma(firma) : null;
    const limpio = !enFirma && editable ? validarTextos(editable, textos[editable]) : null;
    const error = [limpia, limpio].find((v) => v && !v.ok);
    if (error && !error.ok) return setAvisos([{ ok: false, texto: error.error }]);
    if (limpia?.ok) setFirma(limpia.valor);
    if (limpio?.ok && editable) setTextos((t) => ({ ...t, [editable]: limpio.valor }));
    startGuardar(async () => {
      const r = await (limpia?.ok ? guardarFirma(limpia.valor) : guardarTextos(editable, limpio?.ok && limpio.valor)).catch(() => ({
        ok: false as const,
        error: "No se pudo guardar. Recargá la página y probá de nuevo.",
      }));
      setAvisos([r.ok ? { ok: true, texto: "Guardado. Los próximos mails salen así." } : { ok: false, texto: r.error }]);
    });
  }

  function restaurar() {
    setAvisos([]);
    if (enFirma) setFirma(FIRMA_ORIGINAL);
    else if (editable) setTextos((t) => ({ ...t, [editable]: TEXTOS_ORIGINALES[editable] }));
  }

  function enviar(cuales: typeof MAILS) {
    setAvisos([]);
    const para = email.trim();
    startEnviar(async () => {
      const salieron: string[] = [];
      const fallaron: Aviso[] = [];
      // De a uno: Resend limita los envíos por segundo.
      for (const m of cuales) {
        const borrador = { textos: m.tipo === "aviso" ? null : textos[m.tipo], firma };
        const r = await enviarPrueba(para, m.tipo, borrador).catch(() => ({
          ok: false as const,
          error: "No se pudo enviar. Recargá la página y probá de nuevo.",
        }));
        if (r.ok) salieron.push(m.nombre);
        else fallaron.push({ ok: false, texto: `${m.nombre}: ${r.error}` });
      }
      const enviados = salieron.length
        ? [{ ok: true, texto: `Enviado a ${para}: ${salieron.join(", ")}. Si no aparece en unos minutos, revisá Spam y Promociones.` }]
        : [];
      setAvisos([...enviados, ...fallaron]);
    });
  }

  return (
    <div>
      <fieldset>
        <legend className={LABEL}>Qué mail</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {MAILS.map((m) => (
            <label
              key={m.tipo}
              className="cursor-pointer rounded-campo border border-linea px-3 py-2.5 transition has-checked:border-magenta has-checked:bg-magenta/5 has-focus-visible:ring-2 has-focus-visible:ring-magenta/30"
            >
              <input
                type="radio"
                name="tipo"
                value={m.tipo}
                checked={m.tipo === tipo}
                onChange={() => {
                  setTipo(m.tipo);
                  setAvisos([]);
                }}
                className="sr-only"
              />
              <span className="block text-[0.85rem] font-semibold text-navy">
                {m.nombre}
                {m.tipo !== "aviso" && cambioTextos(m.tipo) ? (
                  <span className="ml-2 text-[0.72rem] font-semibold text-mid">Sin guardar</span>
                ) : null}
              </span>
              <span className="mt-0.5 block text-[0.76rem] text-tinta">{m.cuando}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <div className="mb-4 flex gap-1 border-b border-linea">
            {(["textos", "firma"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={solapa === s}
                onClick={() => {
                  setSolapa(s);
                  setAvisos([]);
                }}
                className="-mb-px border-b-2 border-transparent px-3 py-2 text-[0.85rem] font-semibold text-tinta aria-pressed:border-magenta aria-pressed:text-navy"
              >
                {s === "textos" ? "Textos" : "Firma"}
                {s === "firma" && cambioFirma ? <span className="ml-2 text-[0.72rem] text-mid">Sin guardar</span> : null}
              </button>
            ))}
          </div>

          {enFirma ? (
            <div className="grid gap-4">
              <p className="text-[0.8rem] text-tinta">
                Es la misma en todos los mails al cliente. Si dejás una red vacía, su ícono no sale.
              </p>
              {CAMPOS_FIRMA.map(({ campo, label }) => (
                <label key={campo} className="block">
                  <span className={LABEL}>{label}</span>
                  <input
                    value={firma[campo]}
                    maxLength={LARGO_FIRMA}
                    disabled={ocupado}
                    onChange={(e) => setFirma((f) => ({ ...f, [campo]: e.target.value }))}
                    className={CAMPO}
                  />
                </label>
              ))}
            </div>
          ) : editable ? (
            <div className="grid gap-4">
              {CAMPOS_TEXTO.map(({ campo, label, filas }) => {
                const props = {
                  value: textos[editable][campo],
                  maxLength: LARGO_TEXTOS[campo],
                  disabled: ocupado,
                  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                    const valor = e.target.value;
                    setTextos((t) => ({ ...t, [editable]: { ...t[editable], [campo]: valor } }));
                  },
                  className: CAMPO,
                };
                return (
                  <label key={campo} className="block">
                    <span className={LABEL}>{label}</span>
                    {filas ? <textarea rows={filas} {...props} /> : <input {...props} />}
                  </label>
                );
              })}
              <div className="rounded-campo bg-bg px-3 py-2.5 text-[0.78rem] text-tinta">
                <p className="font-semibold text-navy">Se completa solo</p>
                <ul className="mt-1">
                  {Object.entries(VARIABLES[editable]).map(([variable, que]) => (
                    <li key={variable}>
                      <code className="font-mono text-navy">{`{${variable}}`}</code>: {que}
                    </li>
                  ))}
                </ul>
                <p className="mt-2">
                  Una línea en blanco separa párrafos, <code className="font-mono text-navy">**texto**</code> va en
                  negrita y las líneas que empiezan con <code className="font-mono text-navy">1.</code> arman una lista.
                  {editable === "informe" ? " El puntaje y el hallazgo principal salen del informe." : null}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-[0.85rem] text-tinta">
              Este mail no se edita: el texto cambia según lo que haya pasado. El ejemplo es el de una auditoría que
              falló. Es interno y no lleva la firma.
            </p>
          )}

          {enFirma || editable ? (
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={guardar} disabled={ocupado || !hayCambios} className={PRIMARIO}>
                {guardando ? "Guardando…" : "Guardar cambios"}
              </button>
              <button type="button" onClick={restaurar} disabled={ocupado || esOriginal} className={SECUNDARIO}>
                Volver al original
              </button>
            </div>
          ) : null}
        </div>

        <div className="overflow-hidden rounded-campo border border-linea lg:self-start">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-linea bg-bg px-4 py-3">
            <div className="min-w-0 text-[0.8rem]">
              <p className="font-semibold text-navy">{mail.asunto}</p>
              <p className="text-tinta">De: {remitente || "falta EMAIL_FROM"}</p>
            </div>
            <div className="flex gap-1">
              {(["compu", "celular"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={ancho === a}
                  onClick={() => setAncho(a)}
                  className="rounded-full px-3 py-1 text-[0.76rem] font-semibold text-tinta aria-pressed:bg-white aria-pressed:text-navy aria-pressed:shadow-qualita"
                >
                  {a === "compu" ? "Computadora" : "Celular"}
                </button>
              ))}
            </div>
          </div>
          {/* Sin scripts; los links se abren en otra pestaña. */}
          <iframe
            title="Vista previa del mail"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            srcDoc={mail.html.replace("<head>", '<head><base target="_blank">')}
            className="mx-auto block h-[860px] w-full bg-white"
            style={{ maxWidth: ancho === "celular" ? 375 : undefined }}
          />
        </div>
      </div>

      <form
        className="mt-6 border-t border-linea pt-5"
        onSubmit={(evento) => {
          evento.preventDefault();
          const boton = (evento.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          enviar(boton?.value === "todos" ? MAILS : MAILS.filter((m) => m.tipo === tipo));
        }}
      >
        <label htmlFor="email-prueba" className={LABEL}>
          Mandar una prueba a
        </label>
        <div className="flex flex-wrap gap-3">
          <input
            id="email-prueba"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={deshabilitado || ocupado}
            className={`${CAMPO} min-w-[220px] flex-1`}
          />
          <button type="submit" value="uno" disabled={deshabilitado || ocupado || !email.trim()} className={PRIMARIO}>
            {enviando ? "Enviando…" : "Enviar este"}
          </button>
          <button type="submit" value="todos" disabled={deshabilitado || ocupado || !email.trim()} className={SECUNDARIO}>
            Enviar los {MAILS.length}
          </button>
        </div>
        <p className="mt-2 text-[0.8rem] text-tinta">
          {deshabilitado
            ? "Falta configuración para enviar: mirá el panel de abajo. Editar y ver funciona igual."
            : "Sale lo que ves en pantalla, aunque no lo hayas guardado."}
          {!deshabilitado && !imagenesVisibles
            ? " Desde este servidor la firma llega sin imágenes: se ven cuando el mail sale de la app publicada."
            : null}
        </p>
      </form>

      <div aria-live="polite">
        {avisos.map((a) => (
          <p
            key={a.texto}
            className={`mt-4 rounded-campo border px-3 py-2 text-[0.8rem] font-medium ${
              a.ok ? "border-ok/25 bg-okbg text-ok" : "border-warn/25 bg-warnbg text-warn"
            }`}
          >
            {a.texto}
          </p>
        ))}
      </div>
    </div>
  );
}
