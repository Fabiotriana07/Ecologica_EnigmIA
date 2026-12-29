import { Link } from "react-router";

import { ContentHeader, DraftNotice } from "@/app/layouts/HelpLayout";
import { CONTACT_EMAIL } from "@/lib/constants";

// TODO legal: texto provisional. Debe revisarlo un abogado antes de producción.
// Completar los datos del responsable del tratamiento (razón social, NIT, domicilio,
// teléfono) y registrar las bases de datos ante la SIC si aplica.
export default function PrivacyPage() {
  return (
    <>
      <ContentHeader
        title="Política de privacidad"
        lead="Qué datos personales recogemos, para qué los usamos y cómo puedes controlarlos."
        updated="28 de diciembre de 2026"
      />
      <DraftNotice />

      <div className="prose-eco mt-8">
        <p>
          Tratamos tus datos personales conforme a la <strong>Ley 1581 de 2012</strong> de
          protección de datos personales y sus decretos reglamentarios. Al crear una cuenta
          autorizas el tratamiento descrito en esta política.
        </p>

        <h2>1. Responsable del tratamiento</h2>
        <p>
          Ecológica. Datos de contacto: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>

        <h2>2. Qué datos recogemos</h2>
        <ul>
          <li>
            <strong>Al registrarte:</strong> nombre, nombre visible, correo y contraseña. La
            contraseña se guarda cifrada con un algoritmo de una sola vía; nadie puede leerla.
          </li>
          <li>
            <strong>En tu perfil (opcional):</strong> ciudad, teléfono, foto y una descripción
            corta.
          </li>
          <li>
            <strong>Al usar el sitio:</strong> tus publicaciones y sus fotos, mensajes, ofertas,
            favoritos, ventas, reseñas y reportes.
          </li>
          <li>
            <strong>Datos técnicos:</strong> dirección IP y fechas de acceso, para seguridad y para
            limitar abusos.
          </li>
        </ul>
        <p>
          A las fotos que subes les quitamos los metadatos (EXIF), incluida la ubicación GPS que
          guardan muchos celulares.
        </p>

        <h2>3. Para qué los usamos</h2>
        <ul>
          <li>Crear y proteger tu cuenta, e iniciar sesión.</li>
          <li>Mostrar tus publicaciones y permitir que te contacten.</li>
          <li>Enviarte notificaciones y correos sobre tu cuenta y tus conversaciones.</li>
          <li>Calcular la reputación y el impacto ecológico que se ve en los perfiles.</li>
          <li>Moderar contenido, prevenir fraudes y atender reportes.</li>
        </ul>
        <p>No vendemos tus datos ni los usamos para publicidad de terceros.</p>

        <h2>4. Qué es público</h2>
        <p>
          Cualquiera puede ver tu nombre visible, ciudad, foto de perfil, fecha de registro, tus
          publicaciones activas y las reseñas que recibes. Tu teléfono solo se usa si activas el
          contacto por WhatsApp en tu perfil: entonces aparece un botón para escribirte en tus
          publicaciones.<strong>Tu correo nunca se muestra.</strong>
        </p>

        <h2>5. Con quién los compartimos</h2>
        <p>
          Solo con proveedores que necesitamos para operar el sitio (alojamiento y envío de
          correos), bajo acuerdos de confidencialidad, y con autoridades cuando una ley o una orden
          judicial lo exija.
        </p>

        <h2>6. Cookies</h2>
        <p>
          Usamos solo cookies necesarias para mantener tu sesión iniciada de forma segura. No usamos
          cookies de publicidad ni de analítica de terceros.
        </p>

        <h2>7. Cuánto tiempo los guardamos</h2>
        <p>
          Mientras tengas la cuenta activa. Si la eliminas, borramos tus datos personales (nombre,
          correo, teléfono, foto) y ocultamos tus publicaciones. Conservamos de forma anónima las
          ventas y reseñas ya registradas para no alterar la reputación de otras personas, y lo
          mínimo que exija la ley.
        </p>

        <h2>8. Tus derechos</h2>
        <p>Como titular de los datos puedes:</p>
        <ul>
          <li>Conocer, actualizar y rectificar tus datos.</li>
          <li>Pedir prueba de la autorización que nos diste.</li>
          <li>Saber cómo hemos usado tus datos.</li>
          <li>Revocar la autorización y pedir que borremos tus datos.</li>
          <li>Acceder gratis a tus datos.</li>
          <li>
            Presentar quejas ante la Superintendencia de Industria y Comercio (SIC) si consideras
            que no cumplimos la ley.
          </li>
        </ul>

        <h2>9. Cómo ejercerlos</h2>
        <p>
          Puedes editar tus datos en <Link to="/cuenta">Mi cuenta</Link> y eliminar la cuenta en{" "}
          <Link to="/cuenta/seguridad">Seguridad</Link>. Para cualquier otra solicitud escríbenos a{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Respondemos las consultas en
          máximo 10 días hábiles y los reclamos en máximo 15 días hábiles, como indica la ley.
        </p>

        <h2>10. Seguridad</h2>
        <p>
          Protegemos la información con contraseñas cifradas, sesiones que se pueden cerrar desde
          cualquier dispositivo, conexiones cifradas (HTTPS) y acceso restringido al equipo de
          moderación.
        </p>

        <h2>11. Menores de edad</h2>
        <p>Ecológica no está dirigido a menores de 18 años.</p>

        <h2>12. Cambios</h2>
        <p>
          Si cambiamos esta política publicaremos la nueva versión aquí con su fecha y, si el cambio
          es importante, te avisaremos.
        </p>
      </div>
    </>
  );
}
