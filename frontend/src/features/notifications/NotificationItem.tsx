import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  Bell,
  CircleX,
  CreditCard,
  Home,
  MessageCircle,
  Package,
  PackageCheck,
  ShoppingBag,
  TrendingDown,
  Truck,
} from "lucide-react";
import { Link } from "react-router";

import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppNotification } from "@/types";

const ICONS: Record<string, LucideIcon> = {
  order_paid: CreditCard,
  order_preparing: Package,
  order_shipped: Truck,
  order_delivered: Home,
  order_cancelled: CircleX,
  payment_failed: CircleX,
  store_reply: MessageCircle,
  customer_message: MessageCircle,
  new_order: ShoppingBag,
  payment_review: AlertTriangle,
  price_drop: TrendingDown,
  back_in_stock: PackageCheck,
};

export function NotificationItem({
  notification: n,
  onOpen,
  compact = false,
}: {
  notification: AppNotification;
  onOpen: (n: AppNotification) => void;
  compact?: boolean;
}) {
  const Icon = ICONS[n.type] ?? Bell;
  const content = (
    <>
      <span
        className={cn(
          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full",
          n.read ? "bg-muted text-muted-foreground" : "bg-secondary text-primary",
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm", n.read ? "font-medium" : "font-semibold")}>
          {n.title}
        </span>
        <span className={cn("block text-sm text-muted-foreground", compact && "line-clamp-2")}>
          {n.body}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {formatRelative(n.created_at)}
        </span>
      </span>
      {!n.read ? (
        <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-label="Sin leer" />
      ) : null}
    </>
  );
  const cls = cn(
    "flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/70 focus-visible:bg-muted focus-visible:outline-none",
    !n.read && "bg-secondary/30",
  );
  return n.link ? (
    <Link to={n.link} className={cls} onClick={() => onOpen(n)}>
      {content}
    </Link>
  ) : (
    <button type="button" className={cn(cls, "cursor-pointer")} onClick={() => onOpen(n)}>
      {content}
    </button>
  );
}
