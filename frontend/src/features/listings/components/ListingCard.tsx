import { Images, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import {
  ConditionBadge,
  FunctionalBadge,
  HighlightBadge,
} from "@/features/listings/components/badges";
import { ListingPhoto } from "@/features/listings/components/ListingPhoto";
import { formatPrice, formatRelative } from "@/lib/format";
import { listingPath } from "@/lib/paths";
import { cn } from "@/lib/utils";
import type { ListingCardData } from "@/types";

export function ListingCard({
  listing,
  action,
  href,
  className,
  priority,
}: {
  listing: ListingCardData;
  /** Botón superpuesto arriba a la derecha (p. ej. favorito). No va dentro del enlace. */
  action?: ReactNode;
  href?: string | null;
  className?: string;
  priority?: boolean;
}) {
  const title = listing.title || "Publicación sin título";
  const to = href === undefined ? listingPath(listing) : href;
  const dropped =
    listing.previous_price && listing.price && listing.previous_price > listing.price
      ? listing.previous_price
      : null;

  const body = (
    <>
      <div className="relative overflow-hidden rounded-t-[calc(var(--radius-lg)-1px)]">
        <ListingPhoto
          cover={listing.cover}
          alt={title}
          icon={listing.category?.icon}
          priority={priority}
          imgClassName="transition-transform duration-300 ease-(--ease-out-soft) [@media(hover:hover)]:group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute top-2.5 left-2.5">
          <ConditionBadge condition={listing.condition} className="shadow-xs" />
        </div>
        {dropped ? (
          <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full bg-highlight px-2 py-0.5 text-[11px] font-semibold text-highlight-foreground shadow-xs">
            Bajó de precio
          </span>
        ) : null}
        {listing.status === "sold" || listing.status === "reserved" ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/55">
            <span className="rounded-full bg-foreground px-3 py-1 text-xs font-semibold text-background">
              {listing.status === "sold" ? "Vendido" : "Reservado"}
            </span>
          </span>
        ) : null}
        {listing.images_count > 1 ? (
          <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
            <Images className="size-3" aria-hidden="true" />
            {listing.images_count}
            <span className="sr-only"> fotos</span>
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3.5 pt-3">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-lg leading-tight font-bold text-foreground tabular">
            {listing.price ? formatPrice(listing.price) : "Sin precio"}
          </span>
          {dropped ? (
            <span className="text-xs text-muted-foreground tabular line-through">
              {formatPrice(dropped)}
            </span>
          ) : null}
          {listing.is_negotiable ? <HighlightBadge>Negociable</HighlightBadge> : null}
        </div>
        <h3 className="line-clamp-2 font-sans text-[15px] leading-snug font-medium tracking-normal break-words text-foreground">
          {title}
        </h3>
        <div className="mt-auto flex flex-col gap-1 pt-1 text-[13px] text-muted-foreground">
          <FunctionalBadge status={listing.functional_status} short className="text-[13px]" />
          {listing.city ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{listing.city.name}</span>
              {listing.published_at ? (
                <span className="hidden shrink-0 min-[420px]:inline">
                  · {formatRelative(listing.published_at)}
                </span>
              ) : null}
            </span>
          ) : null}
        </div>
      </div>
    </>
  );

  return (
    <article
      className={cn(
        "group relative flex flex-col rounded-lg border bg-card shadow-(--shadow-card) transition-[box-shadow,transform] duration-200 ease-(--ease-out-soft) [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:shadow-(--shadow-lift)",
        className,
      )}
    >
      {to ? (
        <Link
          to={to}
          className="flex flex-1 flex-col rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {body}
        </Link>
      ) : (
        <div className="flex flex-1 flex-col">{body}</div>
      )}
      {action ? <div className="absolute top-2 right-2">{action}</div> : null}
    </article>
  );
}
