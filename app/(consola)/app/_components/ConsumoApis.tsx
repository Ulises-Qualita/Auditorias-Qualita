import { cantidad, consumoDeProveedores, quedaPoco, type Cupo, type Lectura, type Proveedor } from "@/lib/consola/proveedores";
import { Panel } from "./ui";

/** El cupo del mes de cada proveedor de datos. Los números los da el
 *  proveedor: cubren todo lo que usó la cuenta, no solo las auditorías. */

const PROVEEDORES: Array<{ nombre: Proveedor; desc: string; variable: string; cuenta: string }> = [
  {
    nombre: "SerpApi",
    desc: "Anuncios de Google, quién anuncia sobre la marca y ficha de Google.",
    variable: "SERPAPI_API_KEY",
    cuenta: "https://serpapi.com/dashboard",
  },
  {
    nombre: "Apify",
    desc: "Anuncios de Meta.",
    variable: "APIFY_TOKEN",
    cuenta: "https://console.apify.com/billing",
  },
];

export async function ConsumoApis() {
  const { consultado, lecturas } = await consumoDeProveedores();
  const hora = consultado.toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "America/Argentina/Buenos_Aires",
  });

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-2">
        {PROVEEDORES.map(({ nombre, desc, variable, cuenta }) => (
          <Panel
            key={nombre}
            titulo={nombre}
            desc={desc}
            extra={
              <a
                href={cuenta}
                target="_blank"
                rel="noreferrer"
                className="flex-none text-[0.8rem] font-semibold text-magenta underline underline-offset-2"
              >
                Ver cuenta
              </a>
            }
          >
            <Estado nombre={nombre} variable={variable} lectura={lecturas[nombre]} />
          </Panel>
        ))}
      </div>
      <p className="mt-4 text-[0.8rem] text-tinta">
        Datos de cada proveedor a las {hora}. Se actualizan cada 5 minutos y consultarlos no gasta cupo. Sin cupo,
        las auditorías salen igual, con esos datos “a validar”.
      </p>
    </>
  );
}

function Estado({ nombre, variable, lectura }: { nombre: Proveedor; variable: string; lectura: Lectura }) {
  if (lectura === "sin_clave") return <Nota>Falta cargar {variable} en las variables de entorno del servidor.</Nota>;
  if (lectura === "clave") return <Nota>{nombre} rechazó la clave. Revisá {variable} en el servidor.</Nota>;
  if (lectura === null) return <Nota>{nombre} no respondió. Probá de nuevo en un rato.</Nota>;
  return <Medidor cupo={lectura} nombre={nombre} />;
}

function Medidor({ cupo, nombre }: { cupo: Cupo; nombre: Proveedor }) {
  const { unidad, usado, queda, total, renueva } = cupo;
  const porcentaje = total > 0 ? Math.min(100, (usado / total) * 100) : 0;
  const color = queda <= 0 ? "var(--warn)" : quedaPoco(cupo) ? "var(--mid)" : "var(--navy)";

  return (
    <>
      <p className="flex items-baseline gap-2">
        <b className="font-display text-[1.9rem] leading-none font-bold" style={{ color }}>
          {cantidad(unidad, queda)}
        </b>
        <span className="text-[0.85rem] text-tinta">
          {unidad === "usd" ? "disponibles" : "búsquedas disponibles"}
          {queda <= 0 ? " · cupo agotado" : quedaPoco(cupo) ? " · queda poco" : ""}
        </span>
      </p>
      <div
        role="meter"
        aria-label={`Cupo usado de ${nombre}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(porcentaje)}
        className="mt-5 h-1.5 overflow-hidden rounded-full bg-linea2"
      >
        <span className="block h-full rounded-full" style={{ width: `${porcentaje}%`, background: color }} />
      </div>
      <p className="mt-2.5 flex flex-wrap justify-between gap-x-4 text-[0.82rem] text-tinta">
        <span>
          Usado: <b className="font-semibold text-navy">{cantidad(unidad, usado)}</b> de {cantidad(unidad, total)}
        </span>
        {renueva ? <span>Se renueva el {renueva}</span> : null}
      </p>
    </>
  );
}

function Nota({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-campo border border-warn/25 bg-warnbg px-3 py-2 text-[0.82rem] font-medium text-warn">{children}</p>
  );
}
