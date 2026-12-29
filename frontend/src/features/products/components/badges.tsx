import { CircleCheck, CircleDot, CircleX } from "lucide-react";

import {
  CONDITION_LABELS,
  FUNCTIONAL_LABELS,
  FUNCTIONAL_SHORT_LABELS,
  LISTING_STATUS_LABELS,
  type Condition,
  type FunctionalStatus,
  type ListingStatus,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

const CONDITION_STYLES: Record<Condition, string> = {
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
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs leading-none font-semibold whitespace-nowrap",
        CONDITION_STYLES[c],
        className,
      )}
    >
      {CONDITION_LABELS[c]}
    </span>
  );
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

const STATUS_STYLES: Record<ListingStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  active: "bg-cond-like-new-bg text-cond-like-new-fg",
  paused: "bg-cond-parts-bg text-cond-parts-fg",
  reserved: "bg-cond-fair-bg text-cond-fair-fg",
  sold: "bg-cond-good-bg text-cond-good-fg",
  expired: "bg-cond-parts-bg text-cond-parts-fg",
  hidden: "bg-destructive/10 text-destructive",
  deleted: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const s = status as ListingStatus;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs leading-none font-semibold whitespace-nowrap",
        STATUS_STYLES[s] ?? STATUS_STYLES.draft,
        className,
      )}
    >
      {LISTING_STATUS_LABELS[s] ?? status}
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
