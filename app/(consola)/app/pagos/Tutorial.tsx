import type { ReactNode } from "react";

/** Paso a paso para sacar las dos claves del panel de Mercado Pago. Los
 *  nombres de los menús son los del panel de desarrolladores; si Mercado Pago
 *  los cambia, la idea es la misma. */
export function TutorialMercadoPago({ urlAviso, abierto }: { urlAviso: string; abierto: boolean }) {
  const pasos: Array<{ titulo: string; texto: ReactNode }> = [
    {
      titulo: "Entrá con la cuenta que va a cobrar",
      texto: (
        <>
          Abrí{" "}
          <a
            href="https://www.mercadopago.com.ar/developers/panel/app"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-magenta hover:underline"
          >
            Mercado Pago Developers → Tus integraciones ↗
          </a>{" "}
          e iniciá sesión con la cuenta donde querés recibir la plata (la de la empresa, no una personal).
        </>
      ),
    },
    {
      titulo: "Creá una aplicación",
      texto:
        "“Crear aplicación”: un nombre (por ejemplo, Auditoría Qualita), tipo de solución “Pagos online”, ¿usás una plataforma de e-commerce? “No”, y el producto “Checkout Pro”. Aceptá y creala.",
    },
    {
      titulo: "Activá las credenciales de producción",
      texto:
        "Dentro de la aplicación: “Credenciales de producción”. La primera vez te pide el rubro y el sitio web (poné la dirección pública de la auditoría). Al activarlas aparece el Access Token: empieza con APP_USR-. Copialo. No uses las “Credenciales de prueba”: esas no cobran.",
    },
    {
      titulo: "Configurá el aviso de pagos (webhook)",
      texto: (
        <>
          En la misma aplicación: “Webhooks” → “Configurar notificaciones”. En “Modo productivo” pegá{" "}
          <span className="font-mono break-all text-navy">{urlAviso}</span>, marcá el evento “Pagos” y guardá.
          Después tocá “Clave secreta” para verla y copiala.
        </>
      ),
    },
    {
      titulo: "Pegá las dos claves acá abajo",
      texto:
        "El Access Token en el primer campo y la clave secreta en el segundo, y “Comprobar y guardar”. La consola le pregunta a Mercado Pago de quién es la cuenta y te la muestra: confirmá que sea la correcta.",
    },
    {
      titulo: "Probá con una compra real",
      texto:
        "Más abajo en esta página, habilitá la compra de prueba y pagá desde /pagar con tu sesión. Si el pago se acredita solo y te llega el mail con el formulario, está todo conectado.",
    },
  ];

  return (
    <details open={abierto} className="group mb-5 rounded-campo border border-linea">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[0.86rem] font-semibold text-navy">
        Cómo conseguir las claves, paso a paso
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-tinta transition group-open:rotate-180" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <ol className="grid gap-3 border-t border-linea2 px-4 py-4">
        {pasos.map((paso, i) => (
          <li key={paso.titulo} className="flex gap-3">
            <span className="flex size-6 flex-none items-center justify-center rounded-full border border-magenta text-[0.74rem] font-bold text-magenta">
              {i + 1}
            </span>
            <div>
              <b className="text-[0.86rem] font-semibold text-navy">{paso.titulo}</b>
              <p className="mt-0.5 text-[0.82rem] text-tinta">{paso.texto}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="border-t border-linea2 px-4 py-3 text-[0.76rem] text-tinta2">
        El Access Token permite cobrar y devolver con esa cuenta: no lo mandes por mail ni por chat. Si se filtra, en
        Mercado Pago se puede renovar desde la misma pantalla de credenciales, y después hay que cargar el nuevo acá.
      </p>
    </details>
  );
}
