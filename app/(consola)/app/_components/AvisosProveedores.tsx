import { avisosDeProveedores } from "@/lib/consola/proveedores";

/** Avisos del panel: se terminó (o queda poco) el cupo de un proveedor de
 *  datos, o rechazó la clave. Con todo en orden no dibuja nada. */
export async function AvisosProveedores() {
  const avisos = await avisosDeProveedores();
  if (avisos.length === 0) return null;

  return (
    <div role="status" className="mb-6 grid gap-3">
      {avisos.map((aviso) => {
        const color = aviso.nivel === "poco" ? "var(--mid)" : "var(--warn)";
        return (
          <div
            key={aviso.proveedor}
            className="flex items-start gap-3 rounded-card border bg-card px-5 py-4 shadow-qualita"
            style={{ borderColor: color }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke={color}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="mt-0.5 flex-none"
              aria-hidden="true"
            >
              <path d="M12 4 2.8 19.5h18.4L12 4Z" />
              <path d="M12 10v4.5M12 17v.1" />
            </svg>
            <div>
              <b className="font-semibold text-navy">{aviso.titulo}</b>
              <p className="mt-0.5 text-[0.85rem] text-tinta">{aviso.detalle}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
