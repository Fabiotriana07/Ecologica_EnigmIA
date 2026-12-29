import { ChevronDown, Menu, Package, PackageSearch, Tag, UserRound } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { CategoryIcon } from "@/components/common/CategoryIcon";
import { LogoMark } from "@/components/common/Logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/features/auth/auth-context";
import { useCategories } from "@/features/catalog/api";
import { APP_NAME } from "@/lib/constants";

const HELP = [
  { to: "/ayuda/como-comprar", label: "Cómo comprar" },
  { to: "/ayuda/envios", label: "Envíos y entregas" },
  { to: "/ayuda/pagos", label: "Medios de pago" },
  { to: "/ayuda/garantias", label: "Garantías" },
  { to: "/ayuda/devoluciones", label: "Cambios y devoluciones" },
];

/** Menú lateral del celular: cuenta, ofertas, categorías (desplegables) y ayuda. */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const { status } = useAuth();
  const { data: tree } = useCategories();
  const close = () => setOpen(false);
  const linkCls =
    "flex items-center gap-3 rounded-md px-3 py-2.5 text-[15px] font-medium hover:bg-muted";

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menú">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[88vw] max-w-sm gap-0 overflow-y-auto p-0">
        <SheetHeader className="border-b">
          <SheetTitle className="flex items-center gap-2">
            <LogoMark className="size-7" /> {APP_NAME}
          </SheetTitle>
        </SheetHeader>
        <nav aria-label="Menú principal" className="space-y-1 p-3">
          <Link to="/ofertas" onClick={close} className={`${linkCls} text-destructive`}>
            <Tag className="size-5" aria-hidden="true" /> Ofertas
          </Link>
          {status === "authenticated" ? (
            <Link to="/cuenta/pedidos" onClick={close} className={linkCls}>
              <Package className="size-5" aria-hidden="true" /> Mis pedidos
            </Link>
          ) : (
            <Link to="/ingresar" onClick={close} className={linkCls}>
              <UserRound className="size-5" aria-hidden="true" /> Ingresar o crear cuenta
            </Link>
          )}
          <Link to="/rastrear" onClick={close} className={linkCls}>
            <PackageSearch className="size-5" aria-hidden="true" /> Rastrear pedido
          </Link>

          <p className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Categorías
          </p>
          <ul>
            {tree?.map((group) => (
              <li key={group.id}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-3 rounded-md px-3 py-2.5 text-[15px] font-medium hover:bg-muted [&::-webkit-details-marker]:hidden">
                    <CategoryIcon
                      icon={group.icon}
                      className="size-5 text-primary"
                      aria-hidden="true"
                    />
                    <span className="flex-1">{group.name}</span>
                    <ChevronDown
                      className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <ul className="mb-2 ml-11 space-y-0.5 border-l pl-3">
                    <li>
                      <Link
                        to={`/categoria/${group.slug}`}
                        onClick={close}
                        className="block py-1.5 text-sm font-semibold text-primary"
                      >
                        Ver todo
                      </Link>
                    </li>
                    {group.children?.map((child) => (
                      <li key={child.id}>
                        <Link
                          to={`/categoria/${child.slug}`}
                          onClick={close}
                          className="block py-1.5 text-sm text-muted-foreground hover:text-foreground"
                        >
                          {child.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>

          <p className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Ayuda
          </p>
          {HELP.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={close}
              className="block rounded-md px-3 py-2 text-sm hover:bg-muted"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
