import { Link } from "react-router";

import { ContentHeader, DraftNotice } from "@/app/layouts/HelpLayout";

// TODO legal: revisar con un abogado los términos de garantía (Ley 1480 de 2011 y su
// reglamentación) antes de producción, en especial para productos usados.
export default function WarrantyPage() {
  return (
    <>
      <ContentHeader
        eyebrow="Ayuda"
        title="Garantías"
        lead="Todo lo que vendemos tiene garantía. Cada ficha dice cuántos meses cubre."
      />
      <DraftNotice />
      <div className="prose-eco mt-8">
        <h2>Qué cubre</h2>
        <p>
          Fallas de funcionamiento que no se deban a mal uso, golpes, humedad, variaciones de
          voltaje o reparaciones hechas por terceros. La garantía cuenta desde el día de la entrega.
        </p>
        <ul>
          <li>
            <strong>Productos nuevos:</strong> la garantía del fabricante (normalmente 12 meses).
          </li>
          <li>
            <strong>Productos reacondicionados o usados:</strong> la que indica la ficha. Los
            productos «Para repuestos» se venden por sus piezas y la descripción explica su estado.
          </li>
        </ul>
        <p>
          Además, aplica la garantía legal que establece el Estatuto del Consumidor (Ley 1480 de
          2011).
        </p>
        <h2>Cómo hacerla efectiva</h2>
        <ol>
          <li>
            Entra a <Link to="/cuenta/pedidos">Mis pedidos</Link>, abre el pedido y toca «Escribir a
            la tienda».
          </li>
          <li>
            Cuéntanos qué pasa; si puedes, adjunta un video corto en el chat describiendo la falla.
          </li>
          <li>
            Te diremos si lo revisamos en tu casa, lo recogemos o lo llevas a un punto de servicio.
            Si no tiene arreglo, lo cambiamos o te devolvemos el dinero.
          </li>
        </ol>
      </div>
    </>
  );
}
