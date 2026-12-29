import { ChevronRight, Package } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { OrderStatusBadge } from "@/features/products/components/badges";
import { useMyOrders } from "@/features/shop/api";
import { formatDate, formatPrice, formatRelative } from "@/lib/format";
import { orderPath } from "@/lib/paths";
import { cn } from "@/lib/utils";

export default function OrdersPage() {
  const [page, setPage] = useState(1);
  const query = useMyOrders(page);

  return (
    <div className="space-y-5">
      <title>Mis pedidos · Ecológica</title>
      <div>
        <h2 className="text-2xl font-bold">Mis pedidos</h2>
        <p className="mt-1 text-muted-foreground">Sigue tus compras y califica lo que recibiste.</p>
      </div>
      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Aún no tienes pedidos"
          description="Cuando compres algo, aquí verás en qué va."
          action={
            <Button asChild>
              <Link to="/explorar">Explorar productos</Link>
            </Button>
          }
        />
      ) : (
        <>
          <ul className={cn("space-y-3", query.isPlaceholderData && "opacity-60")}>
            {query.data.items.map((order) => (
              <li key={order.code}>
                <Link
                  to={orderPath(order.code)}
                  className="flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/50"
                >
                  <div className="size-16 shrink-0 overflow-hidden rounded-md bg-muted">
                    {order.cover ? (
                      <img
                        src={order.cover}
                        alt=""
                        className="size-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <Package
                        className="m-auto mt-5 size-6 text-muted-foreground"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{order.code}</span>
                      <OrderStatusBadge status={order.status} />
                    </div>
                    <p className="mt-1 truncate text-sm">
                      {order.first_item_title}
                      {order.item_count > 1 ? ` y ${order.item_count - 1} más` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(order.created_at)}
                      {order.status === "pending_payment" && order.payment_expires_at
                        ? ` · pagar ${formatRelative(order.payment_expires_at).replace("dentro de", "en")}`
                        : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular">{formatPrice(order.total)}</p>
                    <ChevronRight
                      className="ml-auto size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={query.data.page} pages={query.data.pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
