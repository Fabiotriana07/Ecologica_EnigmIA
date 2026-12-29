import { MessageCircle, Package, Store } from "lucide-react";
import { NavLink } from "react-router";

import { EmptyState } from "@/components/common/States";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductPhoto } from "@/features/products/components/ProductPhoto";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ConversationSummary } from "@/types";

export function ConversationList({
  items,
  loading,
  basePath = "/mensajes",
  staff = false,
}: {
  items: ConversationSummary[] | undefined;
  loading: boolean;
  basePath?: string;
  staff?: boolean;
}) {
  if (loading && !items) {
    return (
      <ul className="divide-y">
        {Array.from({ length: 5 }).map((_, i) => (
          <li key={i} className="flex gap-3 p-4">
            <Skeleton className="size-11 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          </li>
        ))}
      </ul>
    );
  }
  if (!items?.length) {
    return (
      <EmptyState
        icon={MessageCircle}
        title={staff ? "No hay mensajes" : "Aún no le has escrito a la tienda"}
        description={
          staff
            ? "Cuando un cliente escriba, aparecerá aquí."
            : "Pregúntanos por un producto o por tu pedido y te respondemos aquí."
        }
        className="m-4 border-none bg-transparent"
      />
    );
  }
  return (
    <ul className="divide-y" aria-label="Conversaciones">
      {items.map((c) => (
        <li key={c.id}>
          <NavLink
            to={`${basePath}/${c.id}`}
            className={({ isActive }) =>
              cn(
                "flex gap-3 p-4 transition-colors focus-visible:bg-muted focus-visible:outline-none",
                isActive ? "bg-secondary/70" : "hover:bg-muted/70",
              )
            }
          >
            <div className="relative shrink-0">
              {staff && c.customer ? (
                <UserAvatar name={c.customer.display_name} className="size-11" />
              ) : (
                <span className="flex size-11 items-center justify-center rounded-full bg-secondary text-primary">
                  {c.order_code ? (
                    <Package className="size-5" aria-hidden="true" />
                  ) : (
                    <Store className="size-5" aria-hidden="true" />
                  )}
                </span>
              )}
              {c.product ? (
                <div className="absolute -right-1 -bottom-1 w-6 overflow-hidden rounded-md border-2 border-card">
                  <ProductPhoto cover={c.product.cover} alt="" sizes="24px" />
                </div>
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className={cn("truncate text-sm", c.unread ? "font-bold" : "font-semibold")}>
                  {staff && c.customer ? c.customer.display_name : c.subject}
                </p>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatRelative(c.last_message_at)}
                </span>
              </div>
              {staff ? (
                <p className="truncate text-xs text-muted-foreground">
                  {c.subject}
                  {c.status === "closed" ? " · Cerrada" : ""}
                </p>
              ) : null}
              <div className="mt-0.5 flex items-center gap-2">
                <p
                  className={cn(
                    "min-w-0 flex-1 truncate text-sm",
                    c.unread ? "font-medium text-foreground" : "text-muted-foreground",
                  )}
                >
                  {c.last_message_from_staff && !staff ? "Tienda: " : ""}
                  {c.last_message_preview}
                </p>
                {c.unread ? (
                  <span className="size-2.5 shrink-0 rounded-full bg-primary">
                    <span className="sr-only">Sin leer</span>
                  </span>
                ) : null}
              </div>
            </div>
          </NavLink>
        </li>
      ))}
    </ul>
  );
}
