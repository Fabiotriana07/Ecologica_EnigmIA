import { Link } from "react-router";

import { ContentHeader, DraftNotice } from "@/app/layouts/HelpLayout";

// TODO legal: confirmar con un abogado los plazos y condiciones del derecho de retracto y de la
// reversión del pago (Ley 1480 de 2011, arts. 47 y 51) antes de producción.
export default function ReturnsPage() {
  return (
    <>
      <ContentHeader
        eyebrow="Ayuda"
        title="Cambios y devoluciones"
        lead="Si cambias de opinión o el producto no es lo que esperabas, tienes opciones."
      />
      <DraftNotice />
      <div className="prose-eco mt-8">
        <h2>Derecho de retracto</h2>
        <p>
          Como compraste a distancia, puedes retractarte dentro de los{" "}
          <strong>5 días hábiles</strong> siguientes a la entrega, según el Estatuto del Consumidor
          (Ley 1480 de 2011). El producto debe devolverse en el mismo estado en que lo recibiste,
          con sus accesorios y empaque. Los costos de transporte de la devolución corren por tu
          cuenta y te reintegramos el dinero en un plazo máximo de 30 días calendario.
        </p>
        <h2>Si llegó con un problema</h2>
        <p>
          Si el producto llegó dañado, incompleto o no corresponde a lo que compraste, escríbenos
          desde el pedido apenas lo notes. Lo cambiamos o te devolvemos el dinero sin costo para ti.
        </p>
        <h2>Reversión del pago</h2>
        <p>
          Si pagaste con un medio electrónico y fuiste víctima de fraude, la operación no fue
          solicitada, el producto no llegó o llegó defectuoso, puedes pedir la reversión del pago
          dentro de los 5 días hábiles siguientes a que te enteres, escribiéndonos y avisando a tu
          banco o al emisor del medio de pago.
        </p>
        <h2>Cómo pedirlo</h2>
        <ol>
          <li>
            Ve a <Link to="/cuenta/pedidos">Mis pedidos</Link> y abre el pedido.
          </li>
          <li>Toca «Escribir a la tienda» y cuéntanos qué quieres hacer y por qué.</li>
          <li>Te indicamos cómo y cuándo recogemos el producto.</li>
        </ol>
      </div>
    </>
  );
}
