import type { LucideIcon } from "lucide-react";
import { CreditCard, PackageCheck, Search, ShoppingCart, Star, Truck } from "lucide-react";
import { Link } from "react-router";

import { ContentHeader } from "@/app/layouts/HelpLayout";
import { Button } from "@/components/ui/button";

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Search,
    title: "Encuentra tu producto",
    text: "Busca o filtra por categoría, precio, estado y ficha técnica. Cada producto dice si es nuevo o reacondicionado, cómo funciona y qué garantía tiene.",
  },
  {
    icon: ShoppingCart,
    title: "Agrégalo al carrito",
    text: "Puedes llevar hasta 10 unidades de cada producto. El carrito te muestra el costo de envío a tu ciudad antes de pagar.",
  },
  {
    icon: CreditCard,
    title: "Paga seguro",
    text: "Te llevamos a la pasarela de Wompi para pagar con tarjeta, PSE, Nequi u otros medios. Apartamos tus productos por 60 minutos mientras pagas.",
  },
  {
    icon: PackageCheck,
    title: "Alistamos tu pedido",
    text: "Revisamos el producto, lo empacamos y te avisamos por correo y en tus notificaciones en cada paso.",
  },
  {
    icon: Truck,
    title: "Lo recibes en casa",
    text: "Sigue el envío desde «Mis pedidos». Si va por transportadora, verás la guía para rastrearlo.",
  },
  {
    icon: Star,
    title: "Cuéntanos cómo te fue",
    text: "Cuando lo recibas, califica el producto. Tu opinión ayuda a otros compradores.",
  },
];

export default function HowToBuyPage() {
  return (
    <>
      <ContentHeader
        eyebrow="Ayuda"
        title="Cómo comprar"
        lead="Comprar en Ecológica toma pocos minutos. Necesitas una cuenta para pagar y seguir tus pedidos."
      />
      <ol className="mt-8 grid gap-3 sm:grid-cols-2">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-3.5 rounded-xl border bg-card p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
              <step.icon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold">
                <span className="text-muted-foreground tabular">{i + 1}.</span> {step.title}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="prose-eco mt-10">
        <h2>Preguntas frecuentes</h2>
        <h3>¿Los productos son nuevos o usados?</h3>
        <p>
          Hay de ambos. Cada ficha indica el estado: <strong>Nuevo</strong>,{" "}
          <strong>Como nuevo</strong>, <strong>Buen estado</strong>,{" "}
          <strong>Con detalles de uso</strong> o <strong>Para repuestos</strong>, y si tiene alguna
          falla, la describimos.
        </p>
        <h3>¿Qué pasa si no termino de pagar?</h3>
        <p>
          El pedido queda pendiente y puedes pagarlo desde «Mis pedidos» durante 60 minutos. Si no
          se paga, se cancela solo y los productos vuelven a estar disponibles.
        </p>
        <h3>¿Puedo cambiar la dirección después de pagar?</h3>
        <p>
          Escríbenos desde el pedido lo antes posible. Si aún no lo hemos despachado, la ajustamos.
        </p>
        <h3>¿Tienen tienda física?</h3>
        <p>
          Vendemos en línea y entregamos a domicilio en las ciudades donde tenemos cobertura. Mira{" "}
          <Link to="/ayuda/envios">envíos y entregas</Link>.
        </p>
      </div>
      <div className="mt-10 flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link to="/explorar">
            <Search aria-hidden="true" /> Ver productos
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/rastrear">Rastrear un pedido</Link>
        </Button>
      </div>
    </>
  );
}
