import { CircleCheck, CircleDot, CircleX } from "lucide-react";

import {
  CONDITION_LABELS,
  FUNCTIONAL_LABELS,
  FUNCTIONAL_SHORT_LABELS,
  ORDER_STATUS_LABELS,
  PRODUCT_STATUS_LABELS,
  type Condition,
  type FunctionalStatus,
  type ProductStatus,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/types";

const PILL =
  "inline-flex items-center rounded-full px-2.5 py-1 text-xs leading-none font-semibold whitespace-nowrap";

const CONDITION_STYLES: Record<Condition, string> = {
  new: "bg-primary text-primary-foreground",
  like_new: "bg-cond-like-new-bg text-cond-like-new-fg",
  good: "bg-cond-good-bg text-cond-good-fg",
  fair: "bg-cond-fair-bg text-cond-fair-fg",
  for_parts: "bg-cond-parts-bg text-cond-parts-fg",
};

export function ConditionBadge({
  condition,
  className,
}: {
  condition: string | null | undefined;
  className?: string;
}) {
  if (!condition || !(condition in CONDITION_LABELS)) return null;
  const c = condition as Condition;
  return <span className={cn(PILL, CONDITION_STYLES[c], className)}>{CONDITION_LABELS[c]}</span>;
}

const FUNCTIONAL_ICON = {
  working: CircleCheck,
  partially_working: CircleDot,
  not_working: CircleX,
} as const;

const FUNCTIONAL_COLOR = {
  working: "text-success",
  partially_working: "text-warning",
  not_working: "text-destructive",
} as const;

export function FunctionalBadge({
  status,
  short = false,
  className,
}: {
  status: string | null | undefined;
  short?: boolean;
  className?: string;
}) {
  if (!status || !(status in FUNCTIONAL_LABELS)) return null;
  const s = status as FunctionalStatus;
  const Icon = FUNCTIONAL_ICON[s];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm", className)}>
      <Icon className={cn("size-4 shrink-0", FUNCTIONAL_COLOR[s])} aria-hidden="true" />
      <span>{short ? FUNCTIONAL_SHORT_LABELS[s] : FUNCTIONAL_LABELS[s]}</span>
    </span>
  );
}

const PRODUCT_STATUS_STYLES: Record<ProductStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  active: "bg-cond-like-new-bg text-cond-like-new-fg",
  archived: "bg-cond-parts-bg text-cond-parts-fg",
};

export function ProductStatusBadge({ status, className }: { status: string; className?: string }) {
  const s = status as ProductStatus;
  return (
    <span className={cn(PILL, PRODUCT_STATUS_STYLES[s] ?? PRODUCT_STATUS_STYLES.draft, className)}>
      {PRODUCT_STATUS_LABELS[s] ?? status}
    </span>
  );
}

const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  pending_payment: "bg-highlight/20 text-highlight-foreground",
  paid: "bg-cond-good-bg text-cond-good-fg",
  preparing: "bg-cond-good-bg text-cond-good-fg",
  shipped: "bg-cond-fair-bg text-cond-fair-fg",
  delivered: "bg-cond-like-new-bg text-cond-like-new-fg",
  cancelled: "bg-muted text-muted-foreground",
};

export function OrderStatusBadge({ status, className }: { status: string; className?: string }) {
  const s = status as OrderStatus;
  return (
    <span className={cn(PILL, ORDER_STATUS_STYLES[s] ?? "bg-muted", className)}>
      {ORDER_STATUS_LABELS[s] ?? status}
    </span>
  );
}

/** «Disponible», «Últimas N unidades» o «Agotado». */
export function StockBadge({
  stock,
  inStock,
  className,
}: {
  stock: number;
  inStock: boolean;
  className?: string;
}) {
  if (!inStock)
    return <span className={cn(PILL, "bg-muted text-muted-foreground", className)}>Agotado</span>;
  if (stock <= 2) {
    return (
      <span className={cn(PILL, "bg-highlight/20 text-highlight-foreground", className)}>
        {stock === 1 ? "Última unidad" : `Últimas ${stock} unidades`}
      </span>
    );
  }
  return (
    <span className={cn(PILL, "bg-cond-like-new-bg text-cond-like-new-fg", className)}>
      Disponible
    </span>
  );
}

export function HighlightBadge({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-highlight/20 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-highlight-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}
