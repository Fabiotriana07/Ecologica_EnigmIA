import { MoreHorizontal, ShieldCheck, ShieldOff, UserCheck, UserX } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { Pagination } from "@/components/common/Pagination";
import { ErrorState, Spinner } from "@/components/common/States";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/features/auth/auth-context";
import {
  adminApi,
  useAdminAction,
  useAdminCustomers,
  useCustomerOrders,
} from "@/features/admin/api";
import { FilterTabs, ReasonDialog, SearchInput } from "@/features/admin/components";
import { errorMessage } from "@/lib/api";
import { formatDate, formatNumber, formatPrice } from "@/lib/format";
import { adminOrderPath } from "@/lib/paths";
import { cn } from "@/lib/utils";
import { OrderStatusBadge } from "@/features/products/components/badges";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { AdminCustomer } from "@/types";

const STATUS = {
  active: { label: "Activa", tone: "bg-cond-like-new-bg text-cond-like-new-fg" },
  suspended: { label: "Suspendida", tone: "bg-destructive/10 text-destructive" },
  deleted: { label: "Eliminada", tone: "bg-muted text-muted-foreground" },
} as const;

export default function AdminCustomersPage() {
  const { user: me } = useAuth();
  const [status, setStatus] = useState<"active" | "suspended" | "deleted" | "">("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [suspending, setSuspending] = useState<AdminCustomer | null>(null);
  const [viewing, setViewing] = useState<AdminCustomer | null>(null);
  const query = useAdminCustomers({ status: status || undefined, q: q || undefined, page });
  const suspend = useAdminAction(adminApi.suspendUser);
  const reactivate = useAdminAction(adminApi.reactivateUser);
  const setRole = useAdminAction(adminApi.setRole);

  async function run(promise: Promise<unknown>, message: string) {
    try {
      await promise;
      toast.success(message);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">Clientes</h1>
        <p className="mt-1 text-muted-foreground">Cuentas, roles y suspensiones.</p>
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "Todas" },
            { value: "active", label: "Activas" },
            { value: "suspended", label: "Suspendidas" },
            { value: "deleted", label: "Eliminadas" },
          ]}
        />
        <SearchInput
          value={q}
          onSearch={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Buscar por nombre o correo"
        />
      </div>
      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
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
                  <TableHead>Usuario</TableHead>
                  <TableHead className="hidden md:table-cell">Desde</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Pedidos</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Total comprado</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.items.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <UserAvatar name={u.display_name} className="size-8 text-xs" />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-medium">
                            <button
                              type="button"
                              onClick={() => setViewing(u)}
                              className="max-w-[9rem] cursor-pointer truncate text-left hover:underline sm:max-w-[14rem]"
                            >
                              {u.display_name}
                            </button>
                            {u.role === "admin" ? (
                              <ShieldCheck
                                className="size-4 text-primary"
                                aria-label="Administrador"
                              />
                            ) : null}
                          </p>
                          <p className="max-w-[10.5rem] truncate text-xs text-muted-foreground sm:max-w-[16rem]">
                            {u.email}
                          </p>
                          {u.suspended_reason ? (
                            <p className="max-w-[10.5rem] truncate text-xs text-destructive sm:max-w-[16rem]">
                              {u.suspended_reason}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-sm md:table-cell">
                      {formatDate(u.created_at, { day: undefined })}
                    </TableCell>
                    <TableCell className="hidden text-right tabular sm:table-cell">
                      {formatNumber(u.orders_count)}
                    </TableCell>
                    <TableCell className="hidden text-right tabular lg:table-cell">
                      {u.total_spent ? formatPrice(u.total_spent) : "—"}
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-1 text-xs font-semibold",
                          STATUS[u.status].tone,
                        )}
                      >
                        {STATUS[u.status].label}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      {u.status !== "deleted" && u.id !== me?.id ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Acciones para ${u.display_name}`}
                            >
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {u.status === "active" ? (
                              <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => setSuspending(u)}
                              >
                                <UserX aria-hidden="true" /> Suspender
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onSelect={() =>
                                  void run(
                                    reactivate.mutateAsync({ id: u.id }),
                                    "Cuenta reactivada",
                                  )
                                }
                              >
                                <UserCheck aria-hidden="true" /> Reactivar
                              </DropdownMenuItem>
                            )}
                            {u.role === "admin" ? (
                              <DropdownMenuItem
                                onSelect={() =>
                                  void run(
                                    setRole.mutateAsync({ id: u.id, role: "user" }),
                                    "Ya no es administrador",
                                  )
                                }
                              >
                                <ShieldOff aria-hidden="true" /> Quitar administrador
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onSelect={() =>
                                  void run(
                                    setRole.mutateAsync({ id: u.id, role: "admin" }),
                                    "Ahora es administrador",
                                  )
                                }
                              >
                                <ShieldCheck aria-hidden="true" /> Hacer administrador
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={query.data.page} pages={query.data.pages} onChange={setPage} />
        </>
      )}
      <Sheet open={viewing !== null} onOpenChange={(o) => !o && setViewing(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {viewing ? <CustomerSheet customer={viewing} /> : null}
        </SheetContent>
      </Sheet>
      {suspending ? (
        <ReasonDialog
          open
          onOpenChange={(o) => !o && setSuspending(null)}
          title={`Suspender a ${suspending.display_name}`}
          description="Se cerrarán sus sesiones y no podrá comprar mientras dure la suspensión."
          confirmLabel="Suspender"
          pending={suspend.isPending}
          onConfirm={async (reason) => {
            await run(suspend.mutateAsync({ id: suspending.id, reason }), "Cuenta suspendida");
            setSuspending(null);
          }}
        />
      ) : null}
    </div>
  );
}

function CustomerSheet({ customer }: { customer: AdminCustomer }) {
  const orders = useCustomerOrders(customer.id);
  return (
    <>
      <SheetHeader>
        <SheetTitle>{customer.full_name}</SheetTitle>
        <SheetDescription>
          {customer.email}
          {customer.phone ? ` · ${customer.phone}` : ""}
        </SheetDescription>
      </SheetHeader>
      <div className="space-y-4 px-4 pb-6 text-sm">
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border p-3">
            <dt className="text-muted-foreground">Pedidos pagados</dt>
            <dd className="text-lg font-semibold tabular">{formatNumber(customer.orders_count)}</dd>
          </div>
          <div className="rounded-lg border p-3">
            <dt className="text-muted-foreground">Total comprado</dt>
            <dd className="text-lg font-semibold tabular">{formatPrice(customer.total_spent)}</dd>
          </div>
        </dl>
        <p className="text-muted-foreground">
          Cliente desde {formatDate(customer.created_at)}
          {customer.email_verified ? " · correo verificado" : " · correo sin verificar"}
        </p>
        <h3 className="font-semibold">Pedidos</h3>
        {orders.isPending ? (
          <Spinner />
        ) : orders.data?.length ? (
          <ul className="divide-y rounded-lg border">
            {orders.data.map((o) => (
              <li key={o.code}>
                <Link
                  to={adminOrderPath(o.code)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-muted/50"
                >
                  <span>
                    <span className="font-medium">{o.code}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatDate(o.created_at)}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <OrderStatusBadge status={o.status} />
                    <span className="tabular">{formatPrice(o.total)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Aún no tiene pedidos.</p>
        )}
      </div>
    </>
  );
}
