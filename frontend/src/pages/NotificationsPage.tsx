import { Bell } from "lucide-react";
import { useState } from "react";

import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, PageHeader, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  useMarkAllRead,
  useMarkNotificationRead,
  useNotifications,
} from "@/features/notifications/api";
import { NotificationItem } from "@/features/notifications/NotificationItem";

export default function NotificationsPage() {
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const query = useNotifications(page, unreadOnly);
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllRead();

  return (
    <div className="container-page max-w-3xl pb-12">
      <title>Notificaciones · Ecológica</title>
      <PageHeader
        title="Notificaciones"
        description="Tus pedidos, respuestas de la tienda y bajas de precio de lo que guardaste."
        actions={
          query.data?.unread ? (
            <Button variant="outline" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
              Marcar todo como leído
            </Button>
          ) : null
        }
      />
      <div className="mb-4 flex gap-1.5" role="tablist">
        {[
          { value: false, label: "Todas" },
          { value: true, label: "Sin leer" },
        ].map((tab) => (
          <button
            key={tab.label}
            role="tab"
            type="button"
            aria-selected={unreadOnly === tab.value}
            onClick={() => {
              setUnreadOnly(tab.value);
              setPage(1);
            }}
            className="h-9 cursor-pointer rounded-full border px-3.5 text-sm font-medium text-muted-foreground aria-selected:border-primary aria-selected:bg-primary aria-selected:text-primary-foreground"
          >
            {tab.label}
          </button>
        ))}
      </div>
      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={unreadOnly ? "Estás al día" : "No tienes notificaciones"}
          description="Aquí te contaremos cuando tu pedido avance, la tienda te responda o baje de precio algo que guardaste."
        />
      ) : (
        <>
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {query.data.items.map((n) => (
              <li key={n.id}>
                <NotificationItem
                  notification={n}
                  onOpen={(item) => !item.read && markRead.mutate(item.id)}
                />
              </li>
            ))}
          </ul>
          <Pagination
            className="mt-8"
            page={query.data.page}
            pages={query.data.pages}
            onChange={setPage}
          />
        </>
      )}
    </div>
  );
}
