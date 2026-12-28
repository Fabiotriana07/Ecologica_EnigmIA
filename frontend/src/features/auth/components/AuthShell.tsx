import { MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

import { LogoMark } from "@/components/common/Logo";

const points = [
  { icon: Sparkles, text: "Publica gratis en menos de 3 minutos, desde tu celular." },
  { icon: MessageCircle, text: "Conversa y recibe ofertas sin salir de Ecológica." },
  { icon: ShieldCheck, text: "Reseñas que solo dejan personas que compraron de verdad." },
];

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="container-page py-8 md:py-14">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-xl border bg-card shadow-(--shadow-card) md:grid-cols-[1.05fr_1fr]">
        <div className="px-5 py-8 sm:px-10 sm:py-12">
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          {description ? (
            <p className="mt-2 text-[15px] text-muted-foreground">{description}</p>
          ) : null}
          <div className="mt-7">{children}</div>
          {footer ? <div className="mt-7 text-sm text-muted-foreground">{footer}</div> : null}
        </div>
        <aside
          aria-hidden="true"
          className="relative hidden overflow-hidden bg-primary p-10 text-primary-foreground md:flex md:flex-col md:justify-between"
        >
          <svg
            className="pointer-events-none absolute -right-24 -bottom-24 size-[420px] text-white/[0.07]"
            viewBox="0 0 200 200"
            fill="currentColor"
          >
            <circle cx="100" cy="100" r="100" />
          </svg>
          <svg
            className="pointer-events-none absolute -top-16 right-10 size-56 text-white/[0.06]"
            viewBox="0 0 200 200"
            fill="currentColor"
          >
            <circle cx="100" cy="100" r="100" />
          </svg>
          <div className="relative flex items-center gap-3">
            <LogoMark className="size-10 [&_path]:fill-primary [&_rect]:fill-white" />
            <span className="font-display text-xl font-bold">Ecológica</span>
          </div>
          <div className="relative">
            <p className="font-display text-3xl leading-tight font-semibold text-balance">
              Lo que ya no usas puede ser justo lo que alguien necesita.
            </p>
            <ul className="mt-8 space-y-4">
              {points.map((p) => (
                <li key={p.text} className="flex items-start gap-3 text-[15px] text-white/90">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-white/12">
                    <p.icon className="size-4" />
                  </span>
                  {p.text}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
