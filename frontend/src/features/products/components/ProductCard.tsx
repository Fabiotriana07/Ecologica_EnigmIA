import { Images, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import { RatingStars } from "@/components/common/RatingStars";
import { ConditionBadge, FunctionalBadge } from "@/features/products/components/badges";
import { ProductPhoto } from "@/features/products/components/ProductPhoto";
import { discountPercent, formatPrice } from "@/lib/format";
import { productPath } from "@/lib/paths";
import { cn } from "@/lib/utils";
import type { ProductCardData } from "@/types";

export function ProductCard({
  product,
  action,
  className,
  priority,
}: {
  product: ProductCardData;
  /** Botón superpuesto arriba a la derecha (p. ej. favorito). No va dentro del enlace. */
  action?: ReactNode;
  className?: string;
  priority?: boolean;
}) {
  const title = product.title || "Producto";
  const discount = discountPercent(product.price, product.compare_at_price);
  const lowStock = product.in_stock && product.stock <= 2;

  return (
    <article
      className={cn(
        "group relative flex flex-col rounded-lg border bg-card shadow-(--shadow-card) transition-[box-shadow,transform] duration-200 ease-(--ease-out-soft) [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:shadow-(--shadow-lift)",
        className,
      )}
    >
      <Link
        to={productPath(product)}
        className="flex flex-1 flex-col rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <div className="relative overflow-hidden rounded-t-[calc(var(--radius-lg)-1px)]">
          <ProductPhoto
            cover={product.cover}
            alt={title}
            icon={product.category?.icon}
            priority={priority}
            imgClassName="transition-transform duration-300 ease-(--ease-out-soft) [@media(hover:hover)]:group-hover:scale-[1.03]"
          />
          <div className="pointer-events-none absolute top-2.5 left-2.5 flex max-w-[calc(100%-3.5rem)] flex-wrap gap-1.5">
            <ConditionBadge condition={product.condition} className="shadow-xs" />
            {discount ? (
              <span className="rounded-full bg-destructive px-2 py-1 text-xs leading-none font-bold text-white shadow-xs">
                −{discount} %
              </span>
            ) : null}
          </div>
          {!product.in_stock ? (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/55">
              <span className="rounded-full bg-foreground px-3 py-1 text-xs font-semibold text-background">
                Agotado
              </span>
            </span>
          ) : null}
          {product.images_count > 1 ? (
            <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
              <Images className="size-3" aria-hidden="true" />
              {product.images_count}
              <span className="sr-only"> fotos</span>
            </span>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-3.5 pt-3">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-lg leading-tight font-bold text-foreground tabular">
              {product.price ? formatPrice(product.price) : "Sin precio"}
            </span>
            {discount && product.compare_at_price ? (
              <span className="text-xs text-muted-foreground tabular line-through">
                {formatPrice(product.compare_at_price)}
              </span>
            ) : null}
          </div>
          {discount && product.compare_at_price && product.price ? (
            <span className="-mt-1 text-xs font-semibold text-destructive tabular">
              Ahorras {formatPrice(product.compare_at_price - product.price)}
            </span>
          ) : null}
          <h3 className="line-clamp-2 font-sans text-[15px] leading-snug font-medium tracking-normal break-words text-foreground">
            {title}
          </h3>
          {product.rating_count > 0 ? (
            <RatingStars value={product.rating_avg} count={product.rating_count} />
          ) : null}
          <div className="mt-auto flex flex-col gap-1 pt-1 text-[13px] text-muted-foreground">
            {product.condition !== "new" ? (
              <FunctionalBadge status={product.functional_status} short className="text-[13px]" />
            ) : null}
            {product.warranty_months ? (
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
                Garantía {product.warranty_months} {product.warranty_months === 1 ? "mes" : "meses"}
              </span>
            ) : null}
            {lowStock ? (
              <span className="font-medium text-highlight-foreground">
                {product.stock === 1 ? "¡Última unidad!" : `Quedan ${product.stock}`}
              </span>
            ) : null}
          </div>
        </div>
      </Link>
      {action ? <div className="absolute top-2 right-2">{action}</div> : null}
    </article>
  );
}
