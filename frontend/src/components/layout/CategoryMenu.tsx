import { ChevronDown, LayoutGrid } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";

import { CategoryIcon } from "@/components/common/CategoryIcon";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCategories } from "@/features/catalog/api";
import { cn } from "@/lib/utils";

/**
 * Menú grande con todas las categorías y subcategorías. Abre al pasar el mouse (con una pequeña
 * espera para no abrirse por accidente) y con clic o Enter; se cierra con Escape o al elegir.
 */
export function CategoryMenu({ anchor }: { anchor: React.RefObject<HTMLElement | null> }) {
  const { data: tree } = useCategories();
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  function schedule(next: boolean, delay: number) {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(next), delay);
  }
  const hover = {
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && schedule(true, 120),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && schedule(false, 180),
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor virtualRef={anchor as React.RefObject<HTMLElement>} />
      <PopoverTrigger
        {...hover}
        className={cn(
          "inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
        )}
      >
        <LayoutGrid className="size-4" aria-hidden="true" />
        Categorías
        <ChevronDown
          className={cn("size-4 transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </PopoverTrigger>
      <PopoverContent
        {...hover}
        align="start"
        sideOffset={0}
        className="w-(--radix-popper-anchor-width) max-w-none rounded-t-none rounded-b-xl border-t-0 p-0 shadow-(--shadow-float)"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <nav aria-label="Todas las categorías" className="max-h-[70dvh] overflow-y-auto p-6">
          <ul className="columns-2 gap-8 lg:columns-4 xl:columns-5">
            {tree?.map((group) => (
              <li key={group.id} className="mb-6 break-inside-avoid">
                <Link
                  to={`/categoria/${group.slug}`}
                  onClick={() => setOpen(false)}
                  className="group flex items-center gap-2 font-semibold text-foreground hover:text-primary"
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-primary">
                    <CategoryIcon icon={group.icon} className="size-4" aria-hidden="true" />
                  </span>
                  {group.name}
                </Link>
                <ul className="mt-2 space-y-1.5 pl-10">
                  {group.children?.map((child) => (
                    <li key={child.id}>
                      <Link
                        to={`/categoria/${child.slug}`}
                        onClick={() => setOpen(false)}
                        className="text-sm text-muted-foreground hover:text-primary hover:underline"
                      >
                        {child.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap gap-3 border-t pt-4 text-sm font-semibold">
            <Link
              to="/ofertas"
              onClick={() => setOpen(false)}
              className="text-destructive hover:underline"
            >
              Ver todas las ofertas
            </Link>
            <Link
              to="/explorar"
              onClick={() => setOpen(false)}
              className="text-primary hover:underline"
            >
              Ver todo el catálogo
            </Link>
          </div>
        </nav>
      </PopoverContent>
    </Popover>
  );
}
