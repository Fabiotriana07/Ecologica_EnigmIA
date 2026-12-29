import { Link } from "react-router";

import { ContentHeader } from "@/app/layouts/HelpLayout";

export default function PaymentsPage() {
  return (
    <>
      <ContentHeader
        eyebrow="Ayuda"
        title="Medios de pago"
        lead="Pagas en la pasarela segura de Wompi. Nosotros nunca vemos ni guardamos los datos de tu tarjeta."
      />
      <div className="prose-eco mt-8">
        <h2>Puedes pagar con</h2>
        <ul>
          <li>Tarjetas de crédito y débito.</li>
          <li>PSE (débito desde tu cuenta bancaria).</li>
          <li>Nequi.</li>
          <li>Botón Bancolombia y otros medios que Wompi tenga habilitados.</li>
        </ul>
        <h2>Cómo es el proceso</h2>
        <ol>
          <li>Al confirmar el pedido te llevamos a Wompi con el valor exacto a pagar.</li>
          <li>Eliges el medio de pago y completas los datos allá.</li>
          <li>
            Al terminar, Wompi te devuelve a Ecológica y ves el resultado. También te llega un
            correo.
          </li>
        </ol>
        <h2>Si el pago no pasa</h2>
        <p>
          No se hace ningún cobro y el pedido queda pendiente. Puedes intentarlo otra vez desde{" "}
          <Link to="/cuenta/pedidos">Mis pedidos</Link> durante 60 minutos. Algunos medios, como
          PSE, pueden tardar unos minutos en confirmarse: te avisamos apenas pase.
        </p>
        <h2>Seguridad</h2>
        <p>
          La conexión va cifrada y el pago lo procesa Wompi. Nunca te pediremos datos de tu tarjeta,
          claves ni códigos por chat, correo o teléfono.
        </p>
      </div>
    </>
  );
}
