import type { LucideIcon } from "lucide-react";
import { BadgeAlert, Banknote, KeyRound, MapPin, PlugZap, ScanLine } from "lucide-react";
import { Link } from "react-router";

import { ContentHeader } from "@/app/layouts/HelpLayout";

const TIPS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: MapPin,
    title: "Encuéntrate en un lugar público y de día",
    text: "Un centro comercial, la portería de un conjunto o una estación concurrida. Si vas a recoger algo grande, ve acompañado.",
  },
  {
    icon: PlugZap,
    title: "Pruébalo conectado",
    text: "Pide verlo encendido y funcionando antes de pagar. Si no se puede, que te lo muestren en una videollamada.",
  },
  {
    icon: ScanLine,
    title: "Revisa la placa",
    text: "La etiqueta trae marca, modelo y voltaje. Compárala con la publicación y verifica que el voltaje sirva en tu casa.",
  },
  {
    icon: Banknote,
    title: "No pagues por adelantado",
    text: "Ni anticipos para «separarlo» ni pagos por envío. Paga cuando tengas el aparato y lo hayas revisado.",
  },
  {
    icon: BadgeAlert,
    title: "Desconfía de lo demasiado bueno",
    text: "Precios muy por debajo de lo normal, prisa por cerrar o historias complicadas suelen ser señales de estafa.",
  },
  {
    icon: KeyRound,
    title: "No compartas códigos",
    text: "Nadie de Ecológica te va a pedir tu contraseña ni códigos que lleguen por SMS o correo. No los compartas con nadie.",
  },
];

export default function SafetyPage() {
  return (
    <>
      <ContentHeader
        eyebrow="Ayuda"
        title="Consejos de seguridad"
        lead="La gran mayoría de las ventas salen bien. Estos hábitos te ayudan a que la tuya también."
      />

      <ul className="mt-8 grid gap-3 sm:grid-cols-2">
        {TIPS.map((tip) => (
          <li key={tip.title} className="flex gap-3.5 rounded-xl border bg-card p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
              <tip.icon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold">{tip.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{tip.text}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="prose-eco mt-10">
        <h2>Según el aparato</h2>
        <ul>
          <li>
            <strong>Neveras y congeladores:</strong> si los transportan acostados, déjalos de pie
            unas horas antes de conectarlos. Revisa que enfríen y que el empaque de la puerta selle
            bien.
          </li>
          <li>
            <strong>Lavadoras:</strong> pide ver un ciclo corto con agua: que llene, gire y desagüe
            sin fugas ni ruidos fuertes.
          </li>
          <li>
            <strong>Televisores y monitores:</strong> pon una imagen de un solo color para ver si
            hay píxeles muertos, manchas o líneas.
          </li>
          <li>
            <strong>Estufas, hornos y calentadores a gas:</strong> la instalación la debe hacer un
            técnico certificado. Si huele a gas, no lo compres.
          </li>
          <li>
            <strong>Celulares y tablets:</strong> verifica que el IMEI no esté reportado como
            hurtado, que no tenga cuentas vinculadas y revisa el estado de la batería.
          </li>
          <li>
            <strong>Aires acondicionados:</strong> confirma el voltaje y que incluya la unidad
            exterior si es minisplit. La instalación también es trabajo de un técnico.
          </li>
        </ul>

        <h2>Si algo sale mal</h2>
        <p>
          Reporta la publicación, el perfil o el mensaje con el botón «Reportar». Revisamos cada
          caso y podemos ocultar contenido o suspender cuentas. Si fuiste víctima de un delito,
          denúncialo ante la Policía Nacional o la Fiscalía.
        </p>
        <p>
          ¿Dudas sobre qué se puede vender? Mira los{" "}
          <Link to="/ayuda/prohibidos">artículos prohibidos</Link>.
        </p>
      </div>
    </>
  );
}
