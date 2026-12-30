"use client";

import { useState } from "react";
import s from "./landing.module.css";

const COLUMNAS: [string, string][][] = [
  [
    ["¿Tengo que darles acceso a mis cuentas o contraseñas?", "No. Analizamos lo que se ve desde afuera, igual que lo ve un cliente o un competidor. Solo te pedimos algunos datos de tu empresa en un formulario."],
    ["¿Qué incluye la auditoría?", "Cómo aparece tu empresa en Google, cómo funciona tu publicidad en Google y Meta, qué comunicás en Instagram, si tu web está bien armada o tiene errores y si podés saber de dónde llegan tus consultas. Todo comparado con hasta 3 competidores y con una lista de qué conviene arreglar primero."],
    ["¿Cuánto tarda y cómo la recibo?", "Completás el formulario después de pagar y en 15 a 20 minutos tenés tu auditoría lista, en un link que podés abrir desde el celular o la computadora y compartir con tu equipo."],
    ["¿La voy a entender si no sé de marketing?", "Sí. Está escrita para dueños y gerentes. Cada sección te dice qué encontramos y qué significa para tu empresa."],
  ],
  [
    ["¿Me sirve si no hago publicidad o mi web es muy básica?", "Sí. Vas a ver qué está haciendo tu competencia mientras tanto, cuánto terreno te lleva y por dónde te conviene empezar."],
    ["Ya trabajo con una agencia o tengo a alguien de marketing. ¿Me sirve igual?", "Sí. Te da una mirada de afuera para saber qué está funcionando, qué falta y qué preguntarle a quien te lo maneja."],
    ["¿Cómo puedo pagar?", "@pago"],
    ["¿Qué pasa después? ¿Tengo que contratarlos?", "No, la auditoría es tuya y la podés usar con quien quieras. Si después contratás el Método Qualita, te descontamos lo que pagaste."],
  ],
];

export function Preguntas({ cuotas }: { cuotas: number | null }) {
  const [abierta, setAbierta] = useState("0-0");
  const pago = `Con Mercado Pago, tarjeta de débito o tarjeta de crédito${cuotas ? `, hasta en ${cuotas} cuotas sin interés` : ""}.`;
  return (
    <div className={s.faq}>
      {COLUMNAS.map((lista, c) => (
        <div key={c}>
          {lista.map(([pregunta, respuesta], i) => {
            const id = `${c}-${i}`;
            const activa = abierta === id;
            return (
              <div key={id} data-rv className={s.pregunta}>
                <button type="button" aria-expanded={activa} aria-controls={`faq-${id}`} onClick={() => setAbierta(activa ? "" : id)}>
                  <span>{pregunta}</span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                    {!activa && <path d="M12 5v14" />}
                    <path d="M5 12h14" />
                  </svg>
                </button>
                <p id={`faq-${id}`} hidden={!activa}>{respuesta === "@pago" ? pago : respuesta}</p>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
