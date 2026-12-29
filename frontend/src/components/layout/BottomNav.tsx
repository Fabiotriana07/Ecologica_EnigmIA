import type { LucideIcon } from "lucide-react";
import { Compass, Home, Package, ShoppingCart, UserRound } from "lucide-react";
import { NavLink } from "react-router";

import { useCartCount } from "@/features/cart/cart";
import { cn } from "@/lib/utils";

interface Item {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  end?: boolean;
}

export function BottomNav({ unreadMessages = 0 }: { unreadMessages?: number }) {
  const cartCount = useCartCount();
  const items: Item[] = [
    { to: "/", label: "Inicio", icon: Home, end: true },
    { to: "/explorar", label: "Explorar", icon: Compass },
    { to: "/carrito", label: "Carrito", icon: ShoppingCart, badge: cartCount },
    { to: "/cuenta/pedidos", label: "Pedidos", icon: Package, badge: 0 },
    { to: "/cuenta", label: "Cuenta", icon: UserRound, badge: unreadMessages, end: true },
  ];

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-safe backdrop-blur md:hidden"
    >
      <ul className="grid h-16 grid-cols-5">
        {items.map((item) => {
          const isSell = item.to === "/carrito";
          return (
            <li key={item.to} className="flex">
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                    isActive && !isSell ? "text-primary" : "text-muted-foreground",
                  )
                }
              >
                {isSell ? (
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[var(--shadow-lift)]">
                    <item.icon className="size-5" aria-hidden="true" />
                  </span>
                ) : (
                  <span className="relative">
                    <item.icon className="size-[22px]" strokeWidth={1.75} aria-hidden="true" />
                    {item.badge ? (
                      <span className="absolute -top-1.5 -right-2 min-w-[18px] rounded-full bg-destructive px-1 text-center text-[10px] leading-[18px] font-semibold text-white">
                        {item.badge > 9 ? "9+" : item.badge}
                      </span>
                    ) : null}
                  </span>
                )}
                <span className={cn(isSell && "sr-only")}>{item.label}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
