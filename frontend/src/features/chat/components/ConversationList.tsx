import { MessageCircle } from "lucide-react";
import { NavLink } from "react-router";

import { EmptyState } from "@/components/common/States";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Skeleton } from "@/components/ui/skeleton";
import { ListingPhoto } from "@/features/listings/components/ListingPhoto";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ConversationSummary } from "@/types";

export function ConversationList({
  items,
  loading,
}: {
  items: ConversationSummary[] | undefined;
  loading: boolean;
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
        title="Aún no tienes mensajes"
        description="Cuando le escribas a alguien o te escriban, verás la conversación aquí."
        className="m-4 border-none bg-transparent"
      />
    );
  }
  return (
    <ul className="divide-y" aria-label="Conversaciones">
      {items.map((c) => (
        <li key={c.id}>
          <NavLink
            to={`/mensajes/${c.id}`}
            className={({ isActive }) =>
              cn(
                "flex gap-3 p-4 transition-colors focus-visible:bg-muted focus-visible:outline-none",
                isActive ? "bg-secondary/70" : "hover:bg-muted/70",
              )
            }
          >
            <div className="relative shrink-0">
              <UserAvatar
                name={c.other_party.display_name}
                src={c.other_party.avatar_url}
                className="size-11"
              />
              <div className="absolute -right-1 -bottom-1 w-6 overflow-hidden rounded-md border-2 border-card">
                <ListingPhoto cover={c.listing.cover} alt="" sizes="24px" />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p
                  className={cn("truncate text-sm", c.unread_count ? "font-bold" : "font-semibold")}
                >
                  {c.other_party.display_name}
                </p>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatRelative(c.last_message_at)}
                </span>
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {c.role === "seller" ? "Te escribe por" : "Le escribiste por"} «{c.listing.title}»
              </p>
              <div className="mt-0.5 flex items-center gap-2">
                <p
                  className={cn(
                    "min-w-0 flex-1 truncate text-sm",
                    c.unread_count ? "font-medium text-foreground" : "text-muted-foreground",
                  )}
                >
                  {c.last_message_preview}
                </p>
                {c.unread_count ? (
                  <span className="min-w-5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-5 font-semibold text-primary-foreground tabular">
                    {c.unread_count > 9 ? "9+" : c.unread_count}
                    <span className="sr-only"> sin leer</span>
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
