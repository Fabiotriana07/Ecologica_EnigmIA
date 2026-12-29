import { Heart, MessageCircle, PackageSearch, ShoppingCart, Tag, UserRound } from "lucide-react";
import { useRef } from "react";
import { Link, NavLink } from "react-router";

import { Logo } from "@/components/common/Logo";
import { CategoryMenu } from "@/components/layout/CategoryMenu";
import { MobileMenu } from "@/components/layout/MobileMenu";
import { PromoBar } from "@/components/layout/PromoBar";
import { SearchBar } from "@/components/layout/SearchBar";
import { UserMenu } from "@/components/layout/UserMenu";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-context";
import { useCartCount } from "@/features/cart/cart";
import { useCategories } from "@/features/catalog/api";
import { useCounters } from "@/features/notifications/api";
import { CountBadge, NotificationBell } from "@/features/notifications/NotificationBell";
import { cn } from "@/lib/utils";

function CartButton() {
  const count = useCartCount();
  // Sin aria-label: el nombre sale del texto (visible en pantallas anchas, oculto en las demás),
  // así coincide con lo que se ve.
  return (
    <Button asChild variant="ghost" className="relative h-10 gap-2 px-2.5">
      <Link to="/carrito">
        <ShoppingCart className="size-5" aria-hidden="true" />
        <span className="sr-only text-sm font-semibold xl:not-sr-only">Carrito</span>
        {count ? (
          <span className="sr-only">, {count === 1 ? "1 producto" : `${count} productos`}</span>
        ) : null}
        <span aria-hidden="true">
          <CountBadge count={count} />
        </span>
      </Link>
    </Button>
  );
}

/** Fila inferior en escritorio: menú de categorías, ofertas y accesos rápidos. */
function CategoryBar() {
  const { data: tree } = useCategories();
  const barRef = useRef<HTMLElement>(null);
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    cn(
      "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors hover:bg-muted",
      isActive ? "text-primary" : "text-foreground",
    );
  return (
    <div className="hidden border-t bg-card lg:block">
      <div className="container-page">
        <nav
          ref={barRef}
          aria-label="Secciones de la tienda"
          className="flex h-12 items-center gap-1"
        >
          <CategoryMenu anchor={barRef} />
          <NavLink
            to="/ofertas"
            className="ml-2 inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-bold text-destructive transition-colors hover:bg-destructive/5"
          >
            <Tag className="size-4" aria-hidden="true" /> Ofertas
          </NavLink>
          {tree?.slice(0, 6).map((group, i) => (
            <NavLink
              key={group.id}
              to={`/categoria/${group.slug}`}
              className={(state) => cn(linkCls(state), i >= 4 && "hidden xl:inline-flex")}
            >
              {group.name}
            </NavLink>
          ))}
          <NavLink to="/rastrear" className={(state) => cn(linkCls(state), "ml-auto")}>
            <PackageSearch className="size-4" aria-hidden="true" /> Rastrear pedido
          </NavLink>
        </nav>
      </div>
    </div>
  );
}

export function Header() {
  const { status } = useAuth();
  const counters = useCounters();
  const unreadMessages = counters.data?.unread_messages ?? 0;

  return (
    <>
      <PromoBar />
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
        <div className="container-page flex h-16 items-center gap-2 md:gap-6">
          <MobileMenu />
          <Logo />
          <SearchBar className="hidden max-w-2xl flex-1 md:block" />
          <div className="ml-auto flex items-center gap-1 md:gap-1.5">
            {status === "authenticated" ? (
              <>
                <Button
                  asChild
                  variant="ghost"
                  size="icon"
                  className="hidden sm:inline-flex"
                  aria-label="Mis favoritos"
                >
                  <Link to="/favoritos">
                    <Heart />
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="ghost"
                  size="icon"
                  className="relative hidden md:inline-flex"
                  aria-label={unreadMessages ? `Mensajes, ${unreadMessages} sin leer` : "Mensajes"}
                >
                  <Link to="/mensajes">
                    <MessageCircle />
                    <CountBadge count={unreadMessages} />
                  </Link>
                </Button>
                <NotificationBell />
                <CartButton />
                <UserMenu />
              </>
            ) : status === "anonymous" ? (
              <>
                <Button asChild variant="ghost" className="h-10 gap-2 px-2.5">
                  <Link to="/ingresar">
                    <UserRound className="size-5" aria-hidden="true" />
                    <span className="hidden text-sm font-semibold sm:inline">Ingresar</span>
                    <span className="sr-only sm:hidden">Ingresar</span>
                  </Link>
                </Button>
                <CartButton />
              </>
            ) : (
              <Skeleton className="size-9 rounded-full" />
            )}
          </div>
        </div>
        <div className="container-page pb-2.5 md:hidden">
          <SearchBar />
        </div>
        <CategoryBar />
      </header>
    </>
  );
}
