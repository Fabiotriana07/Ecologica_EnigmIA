import type { LucideIcon } from "lucide-react";
import { Flag, FolderTree, LayoutDashboard, Package, ScrollText, Users } from "lucide-react";
import { NavLink, Outlet } from "react-router";

import { cn } from "@/lib/utils";

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: "/admin", label: "Resumen", icon: LayoutDashboard, end: true },
  { to: "/admin/reportes", label: "Reportes", icon: Flag },
  { to: "/admin/publicaciones", label: "Publicaciones", icon: Package },
  { to: "/admin/usuarios", label: "Usuarios", icon: Users },
  { to: "/admin/categorias", label: "Categorías", icon: FolderTree },
  { to: "/admin/auditoria", label: "Auditoría", icon: ScrollText },
];

export function AdminLayout() {
  return (
    <div className="container-page py-6 md:py-8">
      <title>Administración · Ecológica</title>
      <div className="grid gap-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-8">
        <nav aria-label="Administración" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <p className="mb-3 hidden text-xs font-semibold tracking-wide text-muted-foreground uppercase lg:block">
            Administración
          </p>
          <ul className="flex gap-1.5 lg:flex-col">
            {NAV.map((item) => (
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
