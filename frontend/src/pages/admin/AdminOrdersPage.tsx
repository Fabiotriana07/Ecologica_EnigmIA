import { AlertTriangle, ReceiptText } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";

import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdminOrders, useAdminStats } from "@/features/admin/api";
import { FilterTabs, SearchInput } from "@/features/admin/components";
import { OrderStatusBadge } from "@/features/products/components/badges";
import { ORDER_STATUS_LABELS } from "@/lib/constants";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { adminOrderPath } from "@/lib/paths";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/types";

const STATUSES = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];

export default function AdminOrdersPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const status = (STATUSES as string[]).includes(params.get("estado") ?? "")
    ? (params.get("estado") as OrderStatus)
    : "";
  const q = params.get("q") ?? "";
  const review = params.get("revisar") === "1";
  const page = Number(params.get("page") ?? 1) || 1;
  const counts = useAdminStats().data?.status_counts;
  const query = useAdminOrders({
    status: status || undefined,
    q: q || undefined,
    needs_review: review || undefined,
    page,
  });

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next, { replace: true });
  }

  return (
    <div className="space-y-5">
      <title>Pedidos · Panel</title>
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">Pedidos</h1>
        <p className="mt-1 text-muted-foreground">
          Alista, envía y entrega los pedidos de la tienda.
        </p>
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          value={status}
          onChange={(v) => setParam("estado", v || null)}
          options={[
            { value: "", label: "Todos" },
            ...STATUSES.map((s) => ({
              value: s,
              label: counts?.[s]
                ? `${ORDER_STATUS_LABELS[s]} (${counts[s]})`
                : ORDER_STATUS_LABELS[s],
            })),
          ]}
        />
        <SearchInput
          value={q}
          onSearch={(v) => setParam("q", v || null)}
          placeholder="Código, correo, nombre o celular"
        />
      </div>
      <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
        <Switch checked={review} onCheckedChange={(v) => setParam("revisar", v ? "1" : null)} />
        Solo los que necesitan revisión
      </label>

      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState icon={ReceiptText} title="No hay pedidos con estos filtros" />
      ) : (
        <>
          <div
            className={cn(
              "overflow-hidden rounded-xl border bg-card",
              query.isPlaceholderData && "opacity-60",
            )}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pedido</TableHead>
                  <TableHead className="hidden md:table-cell">Cliente</TableHead>
                  <TableHead className="hidden lg:table-cell">Ciudad</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.items.map((o) => (
                  <TableRow
                    key={o.code}
                    className="cursor-pointer"
                    onClick={() => navigate(adminOrderPath(o.code))}
                  >
                    <TableCell>
                      <a
                        href={adminOrderPath(o.code)}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(adminOrderPath(o.code));
                        }}
                        className="font-semibold hover:underline"
                      >
                        {o.code}
                      </a>
                      {o.needs_review ? (
                        <AlertTriangle
                          className="ml-1.5 inline size-4 text-destructive"
                          aria-label="Necesita revisión"
                        />
                      ) : null}
                      <span className="block text-xs text-muted-foreground">
                        {formatDate(o.created_at, { year: undefined })} · {formatTime(o.created_at)}{" "}
                        · {o.item_count} {o.item_count === 1 ? "producto" : "productos"}
                      </span>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <span className="block max-w-[14rem] truncate">{o.customer_name}</span>
                      <span className="block max-w-[14rem] truncate text-xs text-muted-foreground">
                        {o.customer_email}
                      </span>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">{o.city_name}</TableCell>
                    <TableCell>
                      <OrderStatusBadge status={o.status} />
                    </TableCell>
                    <TableCell className="text-right font-medium tabular">
                      {formatPrice(o.total)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination
            page={query.data.page}
            pages={query.data.pages}
            onChange={(p) => setParam("page", String(p))}
          />
        </>
      )}
    </div>
  );
}
