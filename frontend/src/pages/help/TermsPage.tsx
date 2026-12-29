import { Link } from "react-router";

import { ContentHeader, DraftNotice } from "@/app/layouts/HelpLayout";
import { CONTACT_EMAIL } from "@/lib/constants";

// TODO legal: texto provisional. Debe revisarlo un abogado antes de producción (razón social,
// NIT, domicilio, impuestos incluidos en los precios, condiciones de garantía y PQR).
export default function TermsPage() {
  return (
    <>
      <ContentHeader
        title="Términos y condiciones"
        lead="Las reglas para comprar en Ecológica, en palabras claras."
        updated="29 de diciembre de 2026"
      />
      <DraftNotice />

      <div className="prose-eco mt-8">
        <h2>1. Quiénes somos</h2>
        <p>
          Ecológica es una tienda en línea que vende electrodomésticos y electrónicos nuevos y
          reacondicionados en Colombia. Los productos los vende directamente la empresa; no es un
          espacio para que terceros publiquen.
        </p>

        <h2>2. Tu cuenta</h2>
        <ul>
          <li>
            Para comprar necesitas una cuenta. Debes ser mayor de 18 años y dar datos verdaderos.
          </li>
          <li>
            Cuida tu contraseña. Si sospechas que alguien entró a tu cuenta, cámbiala desde{" "}
            <Link to="/cuenta/seguridad">Seguridad</Link>: se cerrarán las demás sesiones.
          </li>
          <li>
            Puedes eliminar tu cuenta cuando quieras; tus pedidos se conservan por obligación legal.
          </li>
        </ul>

        <h2>3. Productos y precios</h2>
        <ul>
          <li>
            Cada ficha muestra el estado del producto (nuevo o el grado de uso), cómo funciona, sus
            fallas si las tiene, su garantía y fotos reales.
          </li>
          <li>
            Los precios están en pesos colombianos. El costo de envío se muestra antes de pagar.
          </li>
          <li>
            La disponibilidad puede cambiar. Si un producto se agota mientras compras, te avisamos
            antes de cobrar.
          </li>
        </ul>

        <h2>4. Pedidos y pagos</h2>
        <p>
          El pago se hace en la pasarela de Wompi. Al crear el pedido apartamos los productos por 60
          minutos; si el pago no se completa en ese tiempo, el pedido se cancela. El pedido queda
          confirmado cuando la pasarela aprueba el pago. Si después de confirmar no podemos
          cumplirlo, te avisamos y te devolvemos el dinero.
        </p>

        <h2>5. Envíos</h2>
        <p>
          Entregamos en las ciudades con cobertura, con el costo y el tiempo estimado que ves en{" "}
          <Link to="/ayuda/envios">Envíos y entregas</Link>. Los tiempos son estimados y cuentan
          desde la confirmación del pago.
        </p>

        <h2>6. Garantía, retracto y devoluciones</h2>
        <p>
          Aplican la garantía de cada producto y los derechos del Estatuto del Consumidor (Ley 1480
          de 2011), incluidos el derecho de retracto y la reversión del pago. Los detalles están en{" "}
          <Link to="/ayuda/garantias">Garantías</Link> y{" "}
          <Link to="/ayuda/devoluciones">Cambios y devoluciones</Link>.
        </p>

        <h2>7. Opiniones y mensajes</h2>
        <p>
          Solo quienes recibieron un producto pueden opinar sobre él, una vez por compra. Las
          opiniones deben ser honestas y respetuosas; podemos ocultar las ofensivas o que no traten
          sobre el producto. Los mensajes con la tienda son para resolver dudas y atender tus
          pedidos.
        </p>

        <h2>8. Responsabilidad</h2>
        <p>
          Hacemos lo posible para que la información sea exacta y el sitio funcione bien. Nuestra
          responsabilidad se rige por la ley colombiana y en ningún caso limita tus derechos como
          consumidor.
        </p>

        <h2>9. Cambios a estos términos</h2>
        <p>
          Si los cambiamos, publicaremos la nueva versión aquí con su fecha. Los pedidos ya hechos
          se rigen por los términos vigentes al momento de la compra.
        </p>

        <h2>10. Ley aplicable, peticiones, quejas y reclamos</h2>
        <p>
          Estos términos se rigen por las leyes de la República de Colombia. Para peticiones, quejas
          o reclamos escríbenos desde <Link to="/mensajes">Mensajes</Link> o a{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. También puedes acudir a la
          Superintendencia de Industria y Comercio. Sobre tus datos personales, lee la{" "}
          <Link to="/privacidad">política de privacidad</Link>.
        </p>
      </div>
    </>
  );
}
