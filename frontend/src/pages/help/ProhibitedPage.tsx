import { Ban, CheckCircle2 } from "lucide-react";
import { Link } from "react-router";

import { ContentHeader } from "@/app/layouts/HelpLayout";

const PROHIBITED: { title: string; text: string }[] = [
  {
    title: "Artículos robados o sin procedencia",
    text: "Si no puedes explicar de dónde salió, no lo publiques. Celulares con IMEI reportado incluidos.",
  },
  {
    title: "Falsificaciones y réplicas",
    text: "Productos que imitan una marca que no son, o cargadores y baterías «genéricos» presentados como originales.",
  },
  {
    title: "Refrigeración con gas manipulado o con fugas",
    text: "Neveras, congeladores o aires con el circuito de gas abierto, recargado sin técnico o con fugas conocidas.",
  },
  {
    title: "Baterías infladas o dañadas",
    text: "Portátiles, celulares, patinetas o power banks con la batería hinchada, perforada o que se recalienta.",
  },
  {
    title: "Cualquier cosa fuera del rubro",
    text: "Ecológica es solo para electrodomésticos, electrónicos y sus repuestos: nada de ropa, vehículos, animales, medicamentos, armas ni servicios.",
  },
];

export default function ProhibitedPage() {
  return (
    <>
      <ContentHeader
        eyebrow="Ayuda"
        title="Artículos prohibidos"
        lead="Para que comprar aquí sea seguro, hay cosas que no se pueden publicar. Si las vemos, las ocultamos."
      />

      <ul className="mt-8 space-y-3">
        {PROHIBITED.map((item) => (
          <li key={item.title} className="flex gap-3.5 rounded-xl border bg-card p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <Ban className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold">{item.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{item.text}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex gap-3.5 rounded-xl border border-primary/30 bg-secondary/60 p-4">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-sm">
          <strong className="font-semibold">Sí puedes vender aparatos dañados</strong> para
          repuestos o reparación, siempre que lo digas en la publicación y describas la falla.
        </p>
      </div>

      <div className="prose-eco mt-10">
        <h2>¿Qué pasa si publico algo prohibido?</h2>
        <p>
          Ocultamos la publicación y te avisamos el motivo. Si se repite o si hay indicios de
          fraude, suspendemos la cuenta. Cada decisión del equipo de moderación queda registrada.
        </p>
        <p>
          Si ves algo que no debería estar aquí, usa el botón «Reportar». Lee también los{" "}
          <Link to="/ayuda/seguridad">consejos de seguridad</Link> y los{" "}
          <Link to="/terminos">términos y condiciones</Link>.
        </p>
      </div>
    </>
  );
}
