import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { ListingCard } from "@/features/listings/components/ListingCard";
import { cn } from "@/lib/utils";
import type { ListingCardData } from "@/types";

export const GRID_CLASSES =
  "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-6";

export function ListingCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border bg-card" aria-hidden="true">
      <Skeleton className="aspect-[4/3] rounded-none" />
      <div className="space-y-2 p-3.5">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3.5 w-1/2" />
      </div>
    </div>
  );
}

export function ListingGrid({
  items,
  loading,
  skeletons = 8,
  className,
  renderAction,
  dimmed,
}: {
  items: ListingCardData[] | undefined;
  loading?: boolean;
  skeletons?: number;
  className?: string;
  renderAction?: (item: ListingCardData) => ReactNode;
  dimmed?: boolean;
}) {
  if (loading && !items?.length) {
    return (
      <div
        className={cn(GRID_CLASSES, className)}
        role="status"
        aria-label="Cargando publicaciones"
      >
        {Array.from({ length: skeletons }).map((_, i) => (
          <ListingCardSkeleton key={i} />
        ))}
      </div>
    );
  }
  return (
    <ul
      className={cn(
        GRID_CLASSES,
        "transition-opacity duration-200",
        dimmed && "opacity-60",
        className,
      )}
    >
      {items?.map((item, index) => (
        <li key={item.id} className="flex">
          <ListingCard
            listing={item}
            className="w-full"
            priority={index < 4}
            action={renderAction?.(item)}
          />
        </li>
      ))}
    </ul>
  );
}
