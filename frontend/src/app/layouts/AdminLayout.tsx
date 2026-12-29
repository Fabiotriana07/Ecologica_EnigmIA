import type { LucideIcon } from "lucide-react";
import {
  FolderTree,
  GalleryHorizontal,
  LayoutDashboard,
  Mail,
  MessageCircle,
  Package,
  ReceiptText,
  ScrollText,
  Star,
  Truck,
  Users,
} from "lucide-react";
import { NavLink, Outlet } from "react-router";

import { useCounters } from "@/features/notifications/api";
import { cn } from "@/lib/utils";

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: "messages" }[] = [
  { to: "/admin", label: "Resumen", icon: LayoutDashboard, end: true },
  { to: "/admin/pedidos", label: "Pedidos", icon: ReceiptText },
  { to: "/admin/productos", label: "Productos", icon: Package },
  { to: "/admin/mensajes", label: "Mensajes", icon: MessageCircle, badge: "messages" },
  { to: "/admin/clientes", label: "Clientes", icon: Users },
  { to: "/admin/resenas", label: "Reseñas", icon: Star },
  { to: "/admin/envios", label: "Envíos", icon: Truck },
  { to: "/admin/banners", label: "Banners", icon: GalleryHorizontal },
  { to: "/admin/boletin", label: "Boletín", icon: Mail },
  { to: "/admin/categorias", label: "Categorías", icon: FolderTree },
  { to: "/admin/auditoria", label: "Auditoría", icon: ScrollText },
];

export function AdminLayout() {
  const unread = useCounters().data?.unread_messages ?? 0;
  return (
    <div className="container-page py-6 md:py-8">
      <title>Panel de la tienda · Ecológica</title>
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
                  {item.badge && unread ? (
                    <span className="ml-auto min-w-5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-5 font-semibold text-primary-foreground tabular">
                      {unread > 9 ? "9+" : unread}
                      <span className="sr-only"> sin leer</span>
                    </span>
                  ) : null}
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
