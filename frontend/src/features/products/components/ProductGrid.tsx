import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/features/products/components/ProductCard";
import { cn } from "@/lib/utils";
import type { ProductCardData } from "@/types";

export const GRID_CLASSES =
  "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-6";

export function ProductCardSkeleton() {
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

export function ProductGrid({
  items,
  loading,
  skeletons = 8,
  className,
  renderAction,
  dimmed,
}: {
  items: ProductCardData[] | undefined;
  loading?: boolean;
  skeletons?: number;
  className?: string;
  renderAction?: (item: ProductCardData) => ReactNode;
  dimmed?: boolean;
}) {
  if (loading && !items?.length) {
    return (
      <div className={cn(GRID_CLASSES, className)} role="status" aria-label="Cargando productos">
        {Array.from({ length: skeletons }).map((_, i) => (
          <ProductCardSkeleton key={i} />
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
          <ProductCard
            product={item}
            className="w-full"
            priority={index < 4}
            action={renderAction?.(item)}
          />
        </li>
      ))}
    </ul>
  );
}
