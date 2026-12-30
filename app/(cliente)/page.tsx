import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { productoAbierto } from "@/lib/lanzamiento/estado";
import { CUOTAS_SIN_INTERES, CUOTAS_TEXTO, PRECIO_ANTERIOR_TEXTO, PRECIO_TEXTO } from "@/lib/pagos/precio";
import { Barra } from "./_components/Barra";
import m from "./_components/marca.module.css";
import { Animaciones } from "./_landing/Animaciones";
import { Ejemplo } from "./_landing/Ejemplo";
import { Hallazgos } from "./_landing/Hallazgos";
import { Cruz, FlechaDerecha, IconoConsulta, Tilde, Trazo } from "./_landing/iconos";
import s from "./_landing/landing.module.css";
import { Preguntas } from "./_landing/Preguntas";

/** El link a la auditoría anonimizada completa. En null no se muestra: el
 *  diseño lo dejó marcado como pendiente. */
const AUDITORIA_COMPLETA: string | null = null;

/** Cerrado al público, Google no la indexa todavía. `connection()`: el
 *  estado se lee en cada visita, no una vez al compilar (si no, el botón de
 *  /app/lanzamiento no cambiaría la landing hasta el próximo deploy). */
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return {
    title: "Auditoría digital para tu empresa — Qualita Studio",
    description:
      "En 15 a 20 minutos: cómo te encuentran en Google, si tu publicidad trabaja para vos, qué hace tu competencia y dónde se te pierden las consultas.",
    alternates: { canonical: "/" },
    ...((await productoAbierto()) ? {} : { robots: { index: false, follow: false } }),
  };
}

/** Landing de la vista empresa. El diseño y los textos son los de docs/Diseño. */
export default async function Landing() {
  await connection();
  const hastaCuotas = CUOTAS_SIN_INTERES ? `hasta ${CUOTAS_SIN_INTERES} cuotas sin interés` : null;

  return (
    <Animaciones className={s.raiz}>
      <Barra inicio="https://qualita.studio" className={s.e1}>
        <Link href="/pagar" className={`${m.cta} ${s.ctaBarra}`}>
          Hacer mi auditoría <FlechaDerecha />
        </Link>
      </Barra>

      <section className={s.hero}>
        <div className={`${s.ancho} ${s.heroFila}`}>
          <div className={s.heroTexto}>
            <span className={`${s.ey} ${s.e1}`}>Auditoría digital para tu empresa</span>
            <h1>
              <span className={`${s.h1a} ${s.e2}`}>¿Cuántos clientes se te van</span>{" "}
              <span className={`${s.h1b} ${s.e3}`}>sin que te enteres?</span>
            </h1>
            <p className={`${s.heroBajada} ${s.e4}`}>
              En 15 a 20 minutos te mostramos cómo te encuentran en Google, si tu publicidad trabaja para vos, qué está
              haciendo tu competencia y en qué parte se te pierden las consultas.
            </p>
            <div className={`${s.heroBotones} ${s.e5}`}>
              <Link href="/pagar" className={`${m.cta} ${s.ctaGrande}`}>
                Hacer mi auditoría <span aria-hidden="true">→</span>
              </Link>
              <a href="#ejemplo" className={s.enlace}>
                Ver una auditoría real <Trazo><path d="M12 5v14M6 13l6 6 6-6" /></Trazo>
              </a>
            </div>
            <div className={`${s.etiquetas} ${s.e6}`}>
              <span>Lista en 15 a 20 minutos</span>
              <span>Sin pedirte contraseñas</span>
              <span>Con tu competencia al lado</span>
            </div>
          </div>
          <div className={s.heroVisual}>
            <div aria-hidden="true" className={s.halo} />
            <div className={s.qHero}>
              <div className={s.flota}>
                <Image src="/landing/q.png" alt="" width={815} height={806} sizes="780px" loading="eager" fetchPriority="high" />
              </div>
            </div>
            <div className={`${s.tarjeta} ${s.ficha} ${s.e7}`}>
              <div className={s.fichaCab}>
                <span>
                  <Image src="/landing/isotipo.png" alt="" width={18} height={18} />
                  Desarrolladora inmobiliaria · CABA
                </span>
                <span>Datos anonimizados</span>
              </div>
              <Hallazgos />
            </div>
          </div>
        </div>

        <div className={`${s.ancho} ${s.revisamos}`}>
          <div className={s.revisamosCab}>
            <span className={`${s.ey} ${s.e8}`}>Qué revisamos</span>
            <span aria-hidden="true" className={s.e8} />
          </div>
          <div className={s.seis}>
            {CANALES.map((canal, i) => (
              <div key={canal.nombre} className={ENTRADAS[i]}>
                <div className={`${canal.destacado ? s.brilla : s.tarjeta} ${s.canalCaja}`}>
                  <div className={s.canalCab}>
                    <span className={s.iconos}>
                      {canal.iconos.map((icono, n) => (
                        <span key={n}>{icono}</span>
                      ))}
                    </span>
                    <span className={m.mk}>{i + 1}.</span>
                  </div>
                  <div>
                    <h3>{canal.nombre}</h3>
                    <span>({canal.aclara})</span>
                  </div>
                  <p>{canal.texto}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-label="Respaldo" className={s.respaldo}>
        <div className={`${s.ancho} ${s.respaldoGrilla}`}>
          <div data-rv>
            <span className={s.ey}>Nos respaldan</span>
            <span>Formación, alianzas y cultura de trabajo.</span>
          </div>
          <div data-rv>
            <Image src="/landing/universidad-palermo.png" alt="Universidad de Palermo" width={311} height={262} />
            <span>Cátedra a cargo del equipo</span>
          </div>
          <div data-rv>
            <Image src="/landing/digital-house.png" alt="Digital House" width={802} height={67} className={s.logoBajo} />
            <span>En alianza</span>
          </div>
          <div data-rv>
            <Image src="/landing/great-place-to-work.png" alt="Great Place to Work" width={296} height={299} />
            <span>Certificada 2025 – 2026</span>
          </div>
        </div>
      </section>

      <section id="ejemplo" className={`${s.seccion} ${s.banda}`}>
        <div className={`${s.ancho} ${s.col56}`}>
          <div className={s.cabeza}>
            <div>
              <span data-rv className={s.ey}>Una auditoría real</span>
              <Titular claro="Esto es lo que" magenta="te llevás." />
              <p data-rv className={s.bajada}>
                Pantallas de una auditoría que hicimos para una desarrolladora de CABA. Tapamos los nombres; los números
                son los reales.
              </p>
            </div>
            {AUDITORIA_COMPLETA && (
              <a data-rv href={AUDITORIA_COMPLETA} target="_blank" rel="noopener noreferrer" className={s.enlace}>
                Abrir la auditoría completa <Trazo><path d="M7 17L17 7M8 7h9v9" /></Trazo>
              </a>
            )}
          </div>
          <Ejemplo />
        </div>
      </section>

      <section className={s.seccion}>
        <div className={`${s.ancho} ${s.col56} ${s.seguido}`}>
          <span data-rv className={s.ey}>Lo que pasa seguido</span>
          <h2 data-rv>
            <span>Ponés plata en la web,</span> <span>en Instagram y en publicidad,</span>{" "}
            <span>pero nadie te dice</span> <span>qué está funcionando.</span>
          </h2>
          <div className={s.pildoras}>
            <Pildora color="#C72FD4" demora="0s">Web</Pildora>
            <Corte />
            <Pildora color="#FE6F61" demora="-1.3s">Redes</Pildora>
            <Corte />
            <Pildora color="#D24FDE" demora="-2.6s">Publicidad</Pildora>
          </div>
          <div className={s.tres}>
            {[
              "Pagás publicidad sin saber si te trae clientes.",
              "Te escriben, pero no sabés de dónde vienen.",
              "Tu competencia aparece y vos no.",
            ].map((texto, i) => (
              <div data-rv key={texto}>
                <span>0{i + 1}</span>
                <p>{texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="como-funciona" className={`${s.seccion} ${s.banda}`}>
        <div className={`${s.ancho} ${s.col56}`}>
          <div className={s.cabeza}>
            <div>
              <span data-rv className={s.ey}>Cómo funciona</span>
              <Titular claro="De tu mail" magenta="a tu auditoría." />
            </div>
            <p data-rv className={s.bajada} style={{ maxWidth: 420 }}>
              Son cuatro pasos. La auditoría tarda entre 15 y 20 minutos, según cuánta información tengas online. Si no
              querés esperar, cerrá tranquilo: te llega por mail.
            </p>
          </div>
          <div className={s.pasos}>
            {/* Dibujos de cada paso: ilustran, no se leen. */}
            <div className={s.pasosFila} aria-hidden="true">
              <div data-rv className={`${s.tarjeta} ${s.mini} ${s.o1}`}>
                <div className={s.miniCampo}>Tu mail<div>laura@empresa.com.ar</div></div>
                <div className={s.miniBoton}>Ir a pagar <span className={s.nudge}>→</span></div>
              </div>
              <div data-rv className={`${s.tarjeta} ${s.mini} ${s.o2}`}>
                <div className={s.mp}><span>MP</span>Mercado Pago</div>
                <div className={s.miniChips}><span>Crédito</span><span>Débito</span></div>
                <div className={s.miniPrecio}>
                  {PRECIO_ANTERIOR_TEXTO && <s>{PRECIO_ANTERIOR_TEXTO}</s>} <strong>{PRECIO_TEXTO}</strong>
                  {CUOTAS_SIN_INTERES && <><br />{CUOTAS_SIN_INTERES} cuotas sin interés</>}
                </div>
                <div className={s.aprobado}><span className={s.tic}>✓</span>Pago aprobado</div>
              </div>
              <div data-rv className={`${s.tarjeta} ${s.mini} ${s.o3}`}>
                <div className={s.miniCampo}>
                  Tu sitio web
                  <div className={s.enfocado}>
                    <span className={s.tipeo}>
                      {[..."tuempresa.com.ar"].map((letra, i) => <span key={i}>{letra}</span>)}
                      <i className={s.cursor} />
                    </span>
                  </div>
                </div>
                <div className={s.miniCampo}>Instagram de la marca<div>@tuempresa</div></div>
                <div className={s.miniChips}><span>Servicios</span><span>CABA</span></div>
              </div>
              <div data-rv className={`${s.tarjeta} ${s.mini} ${s.o4}`}>
                <div className={s.miniFila}><span>Armando tu auditoría…</span><span>15–20 min</span></div>
                {["Google", "Publicidad", "Instagram", "Competencia"].map((canal, i) => (
                  <div key={canal} className={s.miniFila}>
                    <span>{canal}</span>
                    <span className={s.tic} style={{ animationDelay: `${0.4 + i * 0.6}s` }}>{i < 3 ? "✓" : "…"}</span>
                  </div>
                ))}
                <div className={s.miniAvance}><div /></div>
              </div>
            </div>
            <div className={s.pasosFila} data-linea="grupo">
              <div aria-hidden="true" className={s.riel} />
              <div aria-hidden="true" className={s.trazo} data-linea="trazo" />
              {PASOS.map((paso, i) => (
                <div key={paso.titulo} data-linea="paso" className={`${s.paso} ${ORDENES[i]}`}>
                  <div className={s.punto} data-linea="punto" />
                  <span className={s.pasoTiempo}>{paso.tiempo}</span>
                  <h3>{paso.titulo}</h3>
                  <p>{paso.texto}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="precio" className={s.seccion}>
        <div data-rv className={`${s.ancho} ${s.precio}`}>
          <div className={s.precioIzq}>
            <span data-rv className={s.ey}>Precio</span>
            <div className={s.precioMontos}>
              {PRECIO_ANTERIOR_TEXTO && <s data-rv>{PRECIO_ANTERIOR_TEXTO}</s>}
              <div>
                <span data-rv="crece" className={s.precioMonto}>{PRECIO_TEXTO}</span>
                {CUOTAS_TEXTO && <span>o {CUOTAS_TEXTO}</span>}
              </div>
            </div>
            <ul data-rv className={s.lista}>
              {INCLUYE.map((texto) => (
                <li key={texto}><span aria-hidden="true">→</span>{texto}</li>
              ))}
            </ul>
            <div data-rv className={s.precioPie}>
              <Link href="/pagar" className={`${m.cta} ${s.ctaGrande}`}>
                Hacer mi auditoría <span aria-hidden="true" className={s.nudge}>→</span>
              </Link>
              <span>Mercado Pago · Débito o crédito</span>
            </div>
          </div>
          <div className={s.precioDer}>
            <div data-rv="diagonal" className={s.paraVos}>
              <h3>Es para vos si…</h3>
              <ul className={s.lista}>
                {[
                  "Ya vendés y tenés web o redes andando.",
                  "Ponés plata en publicidad y no sabés qué te devuelve.",
                  "Querés decidir dónde invertir con números.",
                ].map((texto) => (
                  <li key={texto}><span className={s.bola}><Tilde color="#5DCAA5" /></span>{texto}</li>
                ))}
              </ul>
            </div>
            <div data-rv="diagonal" className={s.noEsMomento}>
              <h3>Quizás no es el momento si…</h3>
              <ul className={s.lista}>
                {[
                  "Todavía estás definiendo qué vendés.",
                  "No tenés web ni redes para revisar.",
                  "Buscás que alguien lo resuelva sin mirar los datos.",
                ].map((texto) => (
                  <li key={texto}><span className={s.bola}><Cruz /></span>{texto}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className={`${s.banda} ${s.confian}`}>
        <div className={`${s.ancho} ${s.confianCab}`}>
          <span data-rv className={s.ey}>Confían en nosotros</span>
          <Titular claro="+300 empresas acompañadas" magenta="en 5 años." />
          <p data-rv className={s.bajada}>Industrias, comercios, desarrolladoras y servicios.</p>
        </div>
        <div data-rv className={s.cinta}>
          <div className={s.cintaMovil}>
            {[false, true].map((copia) => (
              <div key={String(copia)} aria-hidden={copia || undefined}>
                {CLIENTES.map(([archivo, nombre, ancho, alto, mostrado]) => (
                  <Image key={archivo} src={`/landing/clientes/${archivo}.png`} alt={copia ? "" : nombre} width={ancho} height={alto} loading="eager" style={{ height: mostrado }} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="preguntas" className={s.preguntas}>
        <div className={`${s.ancho} ${s.preguntasCaja}`}>
          <Titular claro="Preguntas" magenta="frecuentes." />
          <Preguntas cuotas={CUOTAS_SIN_INTERES} />
        </div>
      </section>

      <section className={s.cierre}>
        <div aria-hidden="true" className={s.nubes}><div /><div /><div /><div /><div /></div>
        <div className={s.cierreFila}>
          <div className={s.cierreTexto}>
            <h2>
              <span data-rv>¿Querés saber dónde estás parado?</span> <span data-rv>Hacé tu auditoría.</span>
            </h2>
            <ul className={s.lista}>
              {[
                `${PRECIO_TEXTO}${PRECIO_ANTERIOR_TEXTO ? ` (antes ${PRECIO_ANTERIOR_TEXTO})` : ""}${hastaCuotas ? `, ${hastaCuotas}` : ""}.`,
                "Lista en 15 a 20 minutos.",
                "Sin pedirte contraseñas.",
                "Con tu competencia al lado.",
              ].map((texto) => (
                <li data-rv key={texto}><span className={s.bola}><Tilde /></span>{texto}</li>
              ))}
            </ul>
            <div data-rv>
              <Link href="/pagar" className={s.ctaCierre}>
                Hacer mi auditoría <FlechaDerecha />
              </Link>
            </div>
          </div>
          <div data-rv="q" className={s.qCierre}>
            <div className={s.flota}>
              <Image src="/landing/q.png" alt="" width={815} height={806} sizes="600px" loading="eager" />
            </div>
          </div>
        </div>
        <footer className={s.pie}>
          <div className={s.ancho}>
            <Image src="/landing/logo.png" alt="Qualita Studio" width={587} height={155} sizes="110px" />
            <nav aria-label="Legales">
              <Link href="/terminos">Términos y condiciones</Link>
              <Link href="/privacidad">Política de privacidad</Link>
            </nav>
            <span>
              © {new Date().getFullYear()} Qualita Studio · <a href="https://qualita.studio">qualita.studio</a>
            </span>
          </div>
        </footer>
      </section>
    </Animaciones>
  );
}

const ENTRADAS = [s.e8, s.e9, s.e10, s.e11, s.e12, s.e13];
const ORDENES = [s.o1, s.o2, s.o3, s.o4];

const CANALES: { nombre: string; aclara: string; texto: string; iconos: ReactNode[]; destacado?: boolean }[] = [
  {
    nombre: "Google",
    aclara: "cómo te encuentran",
    texto: "Si aparecés cuando buscan lo que vendés.",
    iconos: [<Image key="g" src="/landing/google.svg" alt="" width={18} height={18} />],
  },
  {
    nombre: "Publicidad",
    aclara: "Google y Meta",
    texto: "Cuánto anunciás y a dónde lleva cada clic.",
    iconos: [
      <Image key="ga" src="/landing/google-ads.svg" alt="" width={19} height={17} />,
      <Image key="m" src="/landing/meta.svg" alt="" width={18} height={12} />,
    ],
  },
  {
    nombre: "Redes",
    aclara: "tu Instagram",
    texto: "Qué comunicás y cómo te va contra los demás.",
    iconos: [<Image key="i" src="/landing/instagram.svg" alt="" width={18} height={18} />],
  },
  {
    nombre: "Tu web",
    aclara: "cómo está armada",
    texto: "Si se entiende qué vendés o tiene errores.",
    iconos: [<Trazo key="w"><rect x="3" y="4.5" width="18" height="13" rx="2" /><path d="M8 21h8M12 17.5V21M3 8.5h18" /></Trazo>],
  },
  {
    nombre: "Consultas",
    aclara: "de dónde llegan",
    texto: "Si podés saber qué canal te trae cada cliente.",
    iconos: [<IconoConsulta key="c" />],
  },
  {
    nombre: "Tu competencia",
    aclara: "qué está haciendo",
    texto: "Hasta 3 competidores, o los buscamos nosotros.",
    iconos: [
      <Trazo key="t">
        <circle cx="8" cy="9" r="3" />
        <circle cx="16.5" cy="9" r="3" />
        <path d="M3 19c.6-3 2.6-4.5 5-4.5s4.4 1.5 5 4.5M11.5 19c.6-3 2.6-4.5 5-4.5s4.4 1.5 5 4.5" />
      </Trazo>,
    ],
    destacado: true,
  },
];

/** El paso 1 dice "tu mail" y no "tu nombre y tu mail", como el diseño: en
 *  /pagar se pide solo el mail; el nombre va en el formulario. */
const PASOS = [
  {
    tiempo: "1 minuto",
    titulo: "Dejás tu mail",
    texto: "Con eso alcanza para empezar. El mail nos sirve para mandarte la auditoría o avisarte si algo falla.",
  },
  {
    tiempo: "En Mercado Pago",
    titulo: "Pagás con débito o crédito",
    texto: `Te llevamos a Mercado Pago.${CUOTAS_SIN_INTERES ? ` Con crédito, hasta ${CUOTAS_SIN_INTERES} cuotas sin interés.` : ""}`,
  },
  {
    tiempo: "3 minutos",
    titulo: "Completás los datos de tu empresa",
    texto: "Tu web, tu Instagram, el rubro y, si querés, tus competidores.",
  },
  {
    tiempo: "15 a 20 minutos",
    titulo: "Recibís tu auditoría",
    texto: "Te queda en un link que abrís desde el celu o la compu y podés compartir con tu equipo. Si te fuiste, te llega por mail.",
  },
];

const INCLUYE = [
  "Cómo aparece tu empresa en Google, y quién aparece cuando no estás.",
  "Cómo funciona tu publicidad en Google y en Meta.",
  "Qué comunicás en Instagram y qué hace tu competencia.",
  "Si tu web está bien armada o tiene errores.",
  "Si podés saber de dónde llega cada consulta.",
];

/** Archivo, nombre, tamaño real y alto con el que se muestra. */
const CLIENTES: [string, string, number, number, number][] = [
  ["ieb", "Grupo IEB", 134, 76, 44],
  ["microsules", "Microsules Argentina", 212, 70, 38],
  ["jj-rebuilders", "JJ Rebuilders", 86, 76, 44],
  ["disegno-milano", "Disegno Milano", 212, 24, 18],
  ["svn", "SVN", 126, 76, 44],
  ["arteplac", "Arteplac", 212, 60, 32],
  ["silvana-ciucci", "Silvana Ciucci", 212, 46, 24],
  ["skiway", "Skiway", 212, 32, 20],
  ["surland", "Surland", 212, 34, 20],
  ["green-company", "Green Company", 212, 74, 38],
];

function Titular({ claro, magenta }: { claro: string; magenta: string }) {
  return (
    <h2 className={s.titular}>
      <span data-rv>{claro}</span> <span data-rv>{magenta}</span>
    </h2>
  );
}

function Pildora({ color, demora, children }: { color: string; demora: string; children: string }) {
  return (
    <div className={s.pildora} style={{ animationDelay: demora }}>
      <div data-rv="crece">
        <span style={{ background: color }} />
        {children}
      </div>
    </div>
  );
}

function Corte() {
  return (
    <div data-rv="linea" aria-hidden="true" className={s.corte}>
      <span />
      <i>✕</i>
      <span />
    </div>
  );
}
