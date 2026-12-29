import type { LucideIcon } from "lucide-react";
import {
  Camera,
  HandCoins,
  Leaf,
  MessageCircle,
  PackageCheck,
  Search,
  Star,
  Store,
} from "lucide-react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { ContentHeader } from "@/app/layouts/HelpLayout";

const BUY: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Search,
    title: "Busca cerca de ti",
    text: "Filtra por categoría, ciudad, precio y estado. Cada aparato trae su ficha técnica y dice si funciona.",
  },
  {
    icon: MessageCircle,
    title: "Escribe o haz una oferta",
    text: "Pregunta lo que necesites desde el chat. Si el precio es negociable, ofrece; la oferta vence en 48 horas.",
  },
  {
    icon: PackageCheck,
    title: "Revísalo y paga al recibir",
    text: "Encuéntrate con quien vende, prueba el aparato conectado y paga solo cuando lo tengas en tus manos.",
  },
  {
    icon: Star,
    title: "Califica",
    text: "Después de la venta, comprador y vendedor se califican. Así la comunidad sabe en quién confiar.",
  },
];

const SELL: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Camera,
    title: "Publica en minutos",
    text: "Sube de 1 a 10 fotos, elige la categoría y completa la ficha. Si tiene alguna falla, cuéntala: vende más rápido.",
  },
  {
    icon: MessageCircle,
    title: "Responde a los interesados",
    text: "Te avisamos cuando alguien te escribe o te hace una oferta. Tú decides si la aceptas.",
  },
  {
    icon: HandCoins,
    title: "Reserva y vende",
    text: "Al aceptar una oferta la publicación queda reservada. Cuando entregues, márcala como vendida.",
  },
  {
    icon: Leaf,
    title: "Suma al impacto",
    text: "Cada aparato vendido es uno menos en la basura. Lo contamos en tu perfil y en el inicio.",
  },
];

function Steps({ items }: { items: typeof BUY }) {
  return (
    <ol className="mt-4 grid gap-3 sm:grid-cols-2">
      {items.map((step, i) => (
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
  );
}

export default function HowItWorksPage() {
  return (
    <>
      <ContentHeader
        eyebrow="Ayuda"
        title="Cómo funciona"
        lead="Ecológica conecta a personas que venden electrodomésticos y electrónicos usados con quienes los necesitan en su ciudad. Publicar y comprar es gratis."
      />

      <section className="mt-8" aria-labelledby="comprar">
        <h2 id="comprar" className="text-xl font-bold">
          Para comprar
        </h2>
        <Steps items={BUY} />
      </section>

      <section className="mt-10" aria-labelledby="vender">
        <h2 id="vender" className="text-xl font-bold">
          Para vender
        </h2>
        <Steps items={SELL} />
      </section>

      <div className="prose-eco mt-10">
        <h2>Preguntas frecuentes</h2>
        <h3>¿Cuánto cuesta?</h3>
        <p>Nada. Publicar, escribir y hacer ofertas es gratis.</p>
        <h3>¿Ecológica recibe el pago o hace los envíos?</h3>
        <p>
          No. El pago y la entrega se acuerdan entre comprador y vendedor. Por eso insistimos en{" "}
          <Link to="/ayuda/seguridad">revisar el aparato antes de pagar</Link> y en nunca pagar por
          adelantado.
        </p>
        <h3>¿Cuánto dura una publicación?</h3>
        <p>
          60 días. Te avisamos antes de que venza para que la renueves si sigue disponible. Puedes
          tener hasta 30 publicaciones activas al tiempo.
        </p>
        <h3>¿Puedo vender algo que no funciona?</h3>
        <p>
          Sí, siempre que lo digas. Marca el estado «Para repuestos» o «Funciona con fallas» y
          describe la falla. Lo que no se puede vender está en{" "}
          <Link to="/ayuda/prohibidos">artículos prohibidos</Link>.
        </p>
        <h3>¿Qué hago si veo algo raro?</h3>
        <p>
          Usa el botón «Reportar» de la publicación, del perfil o del mensaje. Nuestro equipo lo
          revisa y tu reporte es confidencial.
        </p>
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link to="/explorar">
            <Search aria-hidden="true" /> Explorar publicaciones
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/vender">
            <Store aria-hidden="true" /> Publicar un aparato
          </Link>
        </Button>
      </div>
    </>
  );
}
