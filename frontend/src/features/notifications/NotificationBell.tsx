import { Bell } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  useCounters,
  useMarkAllRead,
  useMarkNotificationRead,
  useNotifications,
} from "@/features/notifications/api";
import { NotificationItem } from "@/features/notifications/NotificationItem";

export function CountBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[18px] rounded-full bg-destructive px-1 text-center text-[10px] leading-[18px] font-semibold text-white tabular ring-2 ring-background">
      {count > 9 ? "9+" : count}
    </span>
  );
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const counters = useCounters();
  const list = useNotifications(0, false, open);
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllRead();
  const unread = counters.data?.unread_notifications ?? 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread ? `Notificaciones, ${unread} sin leer` : "Notificaciones"}
        >
          <Bell />
          <CountBadge count={unread} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notificaciones</p>
          {unread ? (
            <button
              type="button"
              className="cursor-pointer text-xs font-medium text-primary hover:underline"
              onClick={() => markAll.mutate()}
            >
              Marcar todo como leído
            </button>
          ) : null}
        </div>
        <div className="max-h-[26rem] overflow-y-auto">
          {list.isPending ? (
            <div className="flex justify-center py-8 text-primary">
              <Spinner />
            </div>
          ) : list.data?.items.length ? (
            <ul className="divide-y">
              {list.data.items.slice(0, 10).map((n) => (
                <li key={n.id}>
                  <NotificationItem
                    compact
                    notification={n}
                    onOpen={(item) => {
                      if (!item.read) markRead.mutate(item.id);
                      setOpen(false);
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              No tienes notificaciones por ahora.
            </p>
          )}
        </div>
        <div className="border-t p-2">
          <Button asChild variant="ghost" className="w-full" onClick={() => setOpen(false)}>
            <Link to="/notificaciones">Ver todas</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
