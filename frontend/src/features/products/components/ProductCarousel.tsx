import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { Link } from "react-router";

import { renderFavorite } from "@/features/favorites/favorite-action";
import { ProductCard } from "@/features/products/components/ProductCard";
import { ProductCardSkeleton } from "@/features/products/components/ProductGrid";
import { cn } from "@/lib/utils";
import type { ProductCardData } from "@/types";

const ITEM = "w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23.5%] xl:w-[19%]";

/** Fila de productos que se desliza de lado, con flechas en escritorio. */
export function ProductCarousel({
  title,
  subtitle,
  href,
  hrefLabel = "Ver todo",
  items,
  loading,
  accent,
  icon,
}: {
  title: string;
  subtitle?: string;
  href: string;
  hrefLabel?: string;
  items: ProductCardData[] | undefined;
  loading?: boolean;
  /** Resalta el título en rojo (ofertas). */
  accent?: boolean;
  icon?: ReactNode;
}) {
  const track = useRef<HTMLUListElement>(null);
  const headingId = useId();

  if (!loading && !items?.length) return null;

  function scroll(direction: 1 | -1) {
    const el = track.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: "smooth" });
  }

  const arrow =
    "hidden size-9 cursor-pointer items-center justify-center rounded-full border bg-card text-foreground shadow-xs transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:flex";

  return (
    <section className="container-page pb-14" aria-labelledby={headingId}>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2
            id={headingId}
            className={cn(
              "flex items-center gap-2 text-2xl font-bold md:text-3xl",
              accent && "text-destructive",
            )}
          >
            {icon}
            {title}
          </h2>
          {subtitle ? <p className="mt-1 text-muted-foreground">{subtitle}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            to={href}
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            {hrefLabel} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <button
            type="button"
            className={arrow}
            onClick={() => scroll(-1)}
            aria-label={`${title}: anteriores`}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={arrow}
            onClick={() => scroll(1)}
            aria-label={`${title}: siguientes`}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <ul
        ref={track}
        className="-mx-4 scrollbar-none flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-3 sm:gap-4 md:mx-0 md:scroll-px-0 md:px-0 lg:gap-5"
      >
        {loading && !items?.length
          ? Array.from({ length: 5 }).map((_, i) => (
              <li key={i} className={ITEM}>
                <ProductCardSkeleton />
              </li>
            ))
          : items?.map((item) => (
              <li key={item.id} className={cn(ITEM, "flex")}>
                <ProductCard product={item} action={renderFavorite(item)} className="w-full" />
              </li>
            ))}
      </ul>
    </section>
  );
}
