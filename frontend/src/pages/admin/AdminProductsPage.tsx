import { Eye, Package, Plus } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdminProducts } from "@/features/admin/api";
import { FilterTabs, SearchInput } from "@/features/admin/components";
import { ProductStatusBadge } from "@/features/products/components/badges";
import { ProductPhoto } from "@/features/products/components/ProductPhoto";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/lib/constants";
import { formatPrice, formatRelative } from "@/lib/format";
import { adminProductPath, productPath } from "@/lib/paths";
import { cn } from "@/lib/utils";

const STATUSES = Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[];

export default function AdminProductsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const status = (STATUSES as string[]).includes(params.get("estado") ?? "")
    ? (params.get("estado") as ProductStatus)
    : "";
  const q = params.get("q") ?? "";
  const low = params.get("bajo") === "1";
  const page = Number(params.get("page") ?? 1) || 1;
  const query = useAdminProducts({
    status: status || undefined,
    q: q || undefined,
    low_stock: low || undefined,
    page,
  });

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next, { replace: true });
  }

  const counts = query.data?.counts;

  return (
    <div className="space-y-5">
      <title>Productos · Panel</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">Productos</h1>
          <p className="mt-1 text-muted-foreground">
            Lo que está a la venta, en borrador o archivado.
          </p>
        </div>
        <Button asChild>
          <Link to="/admin/productos/nuevo">
            <Plus aria-hidden="true" /> Nuevo producto
          </Link>
        </Button>
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          value={status}
          onChange={(v) => setParam("estado", v || null)}
          options={[
            { value: "", label: "Todos" },
            ...STATUSES.map((s) => ({
              value: s,
              label: counts
                ? `${PRODUCT_STATUS_LABELS[s]} (${counts[s] ?? 0})`
                : PRODUCT_STATUS_LABELS[s],
            })),
          ]}
        />
        <SearchInput
          value={q}
          onSearch={(v) => setParam("q", v || null)}
          placeholder="Nombre, marca, modelo o SKU"
        />
      </div>
      <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
        <Switch checked={low} onCheckedChange={(v) => setParam("bajo", v ? "1" : null)} />
        Solo con poco inventario
      </label>
      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState icon={Package} title="No hay productos con estos filtros" />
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
                  <TableHead>Producto</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Precio</TableHead>
                  <TableHead className="text-right">Inventario</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Vendidos</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.items.map((p) => (
                  <TableRow
                    key={p.id}
                    className="cursor-pointer"
                    onClick={() => navigate(adminProductPath(p.id))}
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="hidden w-14 shrink-0 overflow-hidden rounded-md sm:block">
                          <ProductPhoto
                            cover={p.cover}
                            alt=""
                            icon={p.category.icon}
                            sizes="56px"
                          />
                        </div>
                        <div className="min-w-0">
                          <Link
                            to={adminProductPath(p.id)}
                            onClick={(e) => e.stopPropagation()}
                            className="block max-w-[11rem] truncate font-medium hover:underline sm:max-w-[20rem]"
                          >
                            {p.title || "Sin nombre"}
                          </Link>
                          <span className="block max-w-[11rem] truncate text-xs text-muted-foreground sm:max-w-[20rem]">
                            {p.category.name}
                            {p.sku ? ` · ${p.sku}` : ""} · {formatRelative(p.updated_at)}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <ProductStatusBadge status={p.status} />
                    </TableCell>
                    <TableCell className="hidden text-right tabular sm:table-cell">
                      {p.price ? formatPrice(p.price) : "—"}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-medium tabular",
                        p.stock === 0 && "text-destructive",
                      )}
                    >
                      {p.stock}
                    </TableCell>
                    <TableCell className="hidden text-right tabular md:table-cell">
                      {p.sold_count}
                    </TableCell>
                    <TableCell className="text-right">
                      {p.status !== "draft" ? (
                        <Button
                          asChild
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Ver «${p.title}» en la tienda`}
                        >
                          <Link
                            to={productPath(p)}
                            target="_blank"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Eye />
                          </Link>
                        </Button>
                      ) : null}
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
