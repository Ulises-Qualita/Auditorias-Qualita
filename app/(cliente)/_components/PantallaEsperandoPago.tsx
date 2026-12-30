import { Auras } from "./Auras";

/** PROVISORIA: el diseño definitivo lo pasa Qualita. Es solo presentación, así
 *  que se cambia acá sin tocar el flujo. La lógica está en pago/[codigo]. */
export function PantallaEsperandoPago({ email, children }: { email: string; children?: React.ReactNode }) {
  return (
    <section className="relative flex flex-1 items-center overflow-hidden bg-dark text-white">
      <Auras />
      <div className="relative z-10 mx-auto w-full max-w-[520px] px-[clamp(18px,5vw,32px)] py-24 text-center">
        <span
          aria-hidden="true"
          className="mx-auto block size-12 animate-spin rounded-full border-[3px] border-white/15 border-t-coral border-r-magenta motion-reduce:animate-none"
        />
        <h1 role="status" className="mt-7 text-[clamp(1.6rem,4.5vw,2.2rem)] font-bold text-white">
          Esperando el pago
        </h1>
        <p className="mt-3 text-white/70">
          Completá el pago en la pestaña de Mercado Pago. Cuando se acredite, acá aparece el formulario.
        </p>
        {children}
        <p className="mt-10 text-[0.82rem] text-white/55">
          Si pagás en efectivo o por transferencia puede demorar. En ese caso podés cerrar esta página: te mandamos el
          link a {email}.
        </p>
      </div>
    </section>
  );
}
