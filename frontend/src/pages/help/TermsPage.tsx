import { Link } from "react-router";

import { ContentHeader, DraftNotice } from "@/app/layouts/HelpLayout";
import { CONTACT_EMAIL } from "@/lib/constants";

// TODO legal: texto provisional. Debe revisarlo un abogado antes de producción
// (razón social, NIT, domicilio, mecanismo de resolución de conflictos, etc.).
export default function TermsPage() {
  return (
    <>
      <ContentHeader
        title="Términos y condiciones"
        lead="Las reglas para usar Ecológica, en palabras claras."
        updated="28 de diciembre de 2026"
      />
      <DraftNotice />

      <div className="prose-eco mt-8">
        <h2>1. Qué es Ecológica</h2>
        <p>
          Ecológica es un sitio de anuncios clasificados donde personas en Colombia publican y
          encuentran electrodomésticos, electrónicos y repuestos de segunda mano.{" "}
          <strong>
            Ecológica no vende, no compra, no recibe pagos ni hace envíos: no es parte de las
            transacciones.
          </strong>
        </p>

        <h2>2. Tu cuenta</h2>
        <ul>
          <li>Debes ser mayor de 18 años y dar datos verdaderos.</li>
          <li>Una cuenta por persona. Eres responsable de lo que se haga con ella.</li>
          <li>
            Cuida tu contraseña. Si sospechas que alguien entró a tu cuenta, cámbiala desde{" "}
            <Link to="/cuenta/seguridad">Seguridad</Link>: se cerrarán las demás sesiones.
          </li>
          <li>Puedes eliminar tu cuenta cuando quieras desde la misma sección.</li>
        </ul>

        <h2>3. Publicaciones</h2>
        <ul>
          <li>
            Publica solo aparatos que sean tuyos y que puedas entregar. Describe con honestidad su
            estado y sus fallas.
          </li>
          <li>Usa fotos propias del aparato real. Nada de imágenes de catálogo engañosas.</li>
          <li>
            No publiques lo que está en <Link to="/ayuda/prohibidos">artículos prohibidos</Link>.
          </li>
          <li>
            Las publicaciones vencen a los 60 días y hay un máximo de publicaciones activas por
            cuenta.
          </li>
          <li>
            Al publicar nos das permiso para mostrar tus fotos y textos dentro de Ecológica mientras
            la publicación exista.
          </li>
        </ul>

        <h2>4. Compras, ofertas y ventas</h2>
        <p>
          El acuerdo de precio, pago y entrega es entre comprador y vendedor. Una oferta aceptada
          reserva la publicación, pero no obliga a ninguna de las partes a cerrar el negocio.
          Ecológica no garantiza el estado, la calidad ni la legalidad de lo publicado, ni que las
          personas cumplan lo acordado. Te recomendamos seguir los{" "}
          <Link to="/ayuda/seguridad">consejos de seguridad</Link>.
        </p>

        <h2>5. Conducta</h2>
        <ul>
          <li>Trata a los demás con respeto. Nada de insultos, acoso ni discriminación.</li>
          <li>No envíes spam ni uses el chat para promocionar otros sitios.</li>
          <li>No intentes engañar, suplantar a otra persona ni evadir una suspensión.</li>
        </ul>

        <h2>6. Reseñas</h2>
        <p>
          Solo quienes compraron o vendieron pueden calificarse, una vez por venta. Las reseñas
          deben ser honestas y sobre la transacción. Podemos ocultar las que sean ofensivas o
          falsas.
        </p>

        <h2>7. Moderación</h2>
        <p>
          Podemos ocultar publicaciones, mensajes o reseñas y suspender cuentas que incumplan estos
          términos. Te avisamos el motivo cuando ocultamos algo tuyo. Las decisiones del equipo
          quedan registradas.
        </p>

        <h2>8. Responsabilidad</h2>
        <p>
          Ecológica se ofrece tal como está. Hacemos lo posible para que funcione bien y sea seguro,
          pero no respondemos por los acuerdos entre usuarios ni por daños derivados de ellos, en la
          medida que lo permita la ley colombiana.
        </p>

        <h2>9. Cambios</h2>
        <p>
          Si cambiamos estos términos, publicaremos la nueva versión aquí con su fecha y te
          avisaremos si el cambio es importante.
        </p>

        <h2>10. Ley aplicable y contacto</h2>
        <p>
          Estos términos se rigen por las leyes de la República de Colombia. Para dudas o reclamos
          escríbenos a <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Sobre tus datos
          personales, lee la <Link to="/privacidad">política de privacidad</Link>.
        </p>
      </div>
    </>
  );
}
