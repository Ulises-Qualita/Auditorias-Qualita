"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { TOTAL_ANALISIS_S } from "@/lib/diagnostico/progreso";
import { PAUSA_LISTO_MS, VistaEspera, type Espera } from "../[id]/PollingAnalizando";

/** Cuánto se muestra "en la fila" antes de arrancar. */
const EN_FILA_MS = 4_000;
/** Con x10, el análisis típico entero pasa en poco más de un minuto. */
const RAPIDO = 10;

type Escena = "recorrido" | "reintento" | "fallido" | "demorado";

const ESCENAS: [Escena, string][] = [
  ["recorrido", "Recorrido completo"],
  ["reintento", "Falló y se reintenta"],
  ["fallido", "Falló"],
  ["demorado", "Tarda de más"],
];

export function EsperaDePrueba() {
  const [escena, setEscena] = useState<Escena>("recorrido");
  const [velocidad, setVelocidad] = useState(RAPIDO);
  // Cambiar la clave vuelve a montar la escena: arranca de cero.
  const [vuelta, setVuelta] = useState(0);

  const reiniciar = (cambio: () => void) => {
    cambio();
    setVuelta((n) => n + 1);
  };

  return (
    <>
      {escena === "recorrido" ? (
        <Recorrido key={vuelta} velocidad={velocidad} />
      ) : (
        <VistaEspera
          espera={{
            estado: escena === "reintento" ? "esperando" : escena,
            status: "pending",
            transcurridoMs: null,
            reintento: escena === "reintento",
          }}
        />
      )}

      <div className="sticky bottom-0 z-20 border-t border-linea bg-white px-[clamp(18px,5vw,32px)] py-3">
        <div className="mx-auto flex max-w-[1040px] flex-wrap items-center gap-2 text-[0.82rem]">
          <span className="mr-2 font-semibold text-navy">Vista de prueba</span>
          {ESCENAS.map(([valor, texto]) => (
            <Opcion key={valor} activa={escena === valor} onClick={() => reiniciar(() => setEscena(valor))}>
              {texto}
            </Opcion>
          ))}
          {escena === "recorrido" && (
            <span className="flex gap-2 sm:ml-auto">
              <Opcion activa={velocidad === RAPIDO} onClick={() => reiniciar(() => setVelocidad(RAPIDO))}>
                Rápido
              </Opcion>
              <Opcion activa={velocidad === 1} onClick={() => reiniciar(() => setVelocidad(1))}>
                Tiempo real
              </Opcion>
            </span>
          )}
        </div>
      </div>
    </>
  );
}

function Opcion({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={onClick}
      className={`rounded-full border px-3.5 py-1.5 font-medium transition ${
        activa ? "border-navy bg-navy text-white" : "border-linea text-tinta hover:border-tinta2"
      }`}
    >
      {children}
    </button>
  );
}

/** Los mismos estados por los que pasa una auditoría real, con el reloj
 *  acelerado: en la fila → analizando → lista → informe. */
function Recorrido({ velocidad }: { velocidad: number }) {
  const router = useRouter();
  const [espera, setEspera] = useState<Espera>({ estado: "esperando", status: "pending", transcurridoMs: null });

  useEffect(() => {
    const inicio = Date.now() + EN_FILA_MS;
    let salida: ReturnType<typeof setTimeout> | null = null;
    const reloj = setInterval(() => {
      const transcurridoMs = (Date.now() - inicio) * velocidad;
      if (transcurridoMs < 0) return;
      const listo = transcurridoMs >= TOTAL_ANALISIS_S * 1000;
      setEspera({ estado: listo ? "listo" : "esperando", status: "analyzing", transcurridoMs });
      if (listo) {
        clearInterval(reloj);
        salida = setTimeout(() => router.push("/d/ejemplo"), PAUSA_LISTO_MS);
      }
    }, 500);
    return () => {
      clearInterval(reloj);
      if (salida) clearTimeout(salida);
    };
  }, [velocidad, router]);

  return <VistaEspera espera={espera} />;
}
