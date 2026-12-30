import { PantallaSinInforme } from "../../_components/PantallaSinInforme";

export function PagoNoEncontrado() {
  return (
    <PantallaSinInforme titulo="No encontramos este pago">
      Revisá que el link esté completo. Si ya pagaste, escribinos por WhatsApp y lo buscamos.
    </PantallaSinInforme>
  );
}

export function PagoDevuelto() {
  return (
    <PantallaSinInforme titulo="Este pago fue devuelto">
      Si querés la auditoría, podés hacer un pago nuevo. Cualquier duda, escribinos.
    </PantallaSinInforme>
  );
}
