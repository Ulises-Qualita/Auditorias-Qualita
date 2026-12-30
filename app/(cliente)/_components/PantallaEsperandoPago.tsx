import { TarjetaMensaje } from "./Compra";
import s from "./compra.module.css";

/** Solo presentación; la lógica está en pago/[codigo]. */
export function PantallaEsperandoPago({ email, children }: { email: string; children?: React.ReactNode }) {
  return (
    <TarjetaMensaje titulo="Esperando el pago" girando>
      <p style={{ fontSize: 17, maxWidth: 520 }}>
        Completá el pago en la pestaña de Mercado Pago. Cuando se acredite, acá aparece el formulario.
      </p>
      {children}
      <p className={s.chico} style={{ maxWidth: 480 }}>
        Si el pago demora en acreditarse, podés cerrar esta página: te mandamos el link a{" "}
        <strong className={s.fuerte}>{email}</strong>.
      </p>
    </TarjetaMensaje>
  );
}
