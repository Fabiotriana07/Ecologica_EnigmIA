import type { LucideIcon } from "lucide-react";
import { KeyRound, MapPin, Package, UserRound } from "lucide-react";
import { NavLink, Outlet } from "react-router";

import { cn } from "@/lib/utils";

export interface AccountNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const ACCOUNT_NAV: AccountNavItem[] = [
  { to: "/cuenta/pedidos", label: "Mis pedidos", icon: Package },
  { to: "/cuenta/direcciones", label: "Direcciones", icon: MapPin },
  { to: "/cuenta", label: "Perfil", icon: UserRound, end: true },
  { to: "/cuenta/seguridad", label: "Seguridad", icon: KeyRound },
];

export function AccountLayout() {
  return (
    <div className="container-page py-6 md:py-10">
      <h1 className="text-2xl font-bold md:text-3xl">Mi cuenta</h1>
      <div className="mt-6 grid gap-6 md:grid-cols-[220px_1fr] md:gap-10">
        <nav
          aria-label="Secciones de mi cuenta"
          className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0"
        >
          <ul className="flex gap-1.5 md:flex-col">
            {ACCOUNT_NAV.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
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
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export function AccountSection({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("rounded-xl border bg-card p-5 shadow-(--shadow-card) sm:p-7", className)}
    >
      <h2 className="font-sans text-lg font-semibold tracking-normal">{title}</h2>
      {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}
