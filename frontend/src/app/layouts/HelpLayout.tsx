import type { LucideIcon } from "lucide-react";
import {
  Compass,
  CreditCard,
  FileText,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
  Truck,
} from "lucide-react";
import type { ReactNode } from "react";
import { NavLink, Outlet } from "react-router";

import { cn } from "@/lib/utils";

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/ayuda/como-comprar", label: "Cómo comprar", icon: Compass },
  { to: "/ayuda/envios", label: "Envíos y entregas", icon: Truck },
  { to: "/ayuda/pagos", label: "Medios de pago", icon: CreditCard },
  { to: "/ayuda/garantias", label: "Garantías", icon: ShieldCheck },
  { to: "/ayuda/devoluciones", label: "Cambios y devoluciones", icon: RotateCcw },
  { to: "/terminos", label: "Términos y condiciones", icon: FileText },
  { to: "/privacidad", label: "Política de privacidad", icon: LockKeyhole },
];

export function HelpLayout() {
  return (
    <div className="container-page py-6 md:py-10">
      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-12">
        <nav
          aria-label="Ayuda"
          className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0"
        >
          <p className="mb-3 hidden text-xs font-semibold tracking-wide text-muted-foreground uppercase lg:block">
            Ayuda
          </p>
          <ul className="flex gap-1.5 lg:sticky lg:top-24 lg:flex-col">
            {NAV.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
                      isActive
                        ? "bg-secondary text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )
                  }
                >
                  <item.icon className="size-4" aria-hidden="true" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <article className="min-w-0">
          <Outlet />
        </article>
      </div>
    </div>
  );
}

export function ContentHeader({
  eyebrow,
  title,
  lead,
  updated,
}: {
  eyebrow?: string;
  title: string;
  lead?: ReactNode;
  updated?: string;
}) {
  return (
    <header className="max-w-[68ch] border-b pb-6">
      <title>{`${title} · Ecológica`}</title>
      {eyebrow ? (
        <p className="text-sm font-semibold tracking-wide text-primary uppercase">{eyebrow}</p>
      ) : null}
      <h1 className="mt-1 text-3xl font-bold md:text-4xl">{title}</h1>
      {lead ? <p className="mt-3 text-lg text-pretty text-muted-foreground">{lead}</p> : null}
      {updated ? (
        <p className="mt-3 text-sm text-muted-foreground">Última actualización: {updated}</p>
      ) : null}
    </header>
  );
}

/** Aviso visible de que un texto legal es provisional. */
export function DraftNotice() {
  return (
    <p className="mt-6 max-w-[68ch] rounded-lg border border-highlight/40 bg-highlight/10 px-4 py-3 text-sm text-highlight-foreground">
      Texto provisional. Debe revisarlo un abogado antes de publicar el sitio.
    </p>
  );
}
