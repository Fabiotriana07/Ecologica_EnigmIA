import { ArrowLeftRight, ShoppingCart, X } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { RatingStars } from "@/components/common/RatingStars";
import { EmptyState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { cart } from "@/features/cart/cart";
import { useCompare } from "@/features/products/api";
import { ConditionBadge, StockBadge } from "@/features/products/components/badges";
import { ProductPhoto } from "@/features/products/components/ProductPhoto";
import { compareList, useCompareIds } from "@/features/products/compare";
import { FUNCTIONAL_LABELS, type FunctionalStatus } from "@/lib/constants";
import { formatPrice } from "@/lib/format";
import { productPath } from "@/lib/paths";

export default function ComparePage() {
  const ids = useCompareIds();
  const navigate = useNavigate();
  const { data, isPending } = useCompare(ids);

  if (!ids.length) {
    return (
      <div className="container-page py-10">
        <title>Comparar · Ecológica</title>
        <EmptyState
          icon={ArrowLeftRight}
          title="No hay productos para comparar"
          description="En la ficha de un producto toca «Comparar» para agregarlo (hasta 4)."
          action={
            <Button asChild>
              <Link to="/explorar">Explorar productos</Link>
            </Button>
          }
        />
      </div>
    );
  }
  if (isPending || !data) {
    return (
      <div className="flex justify-center py-24 text-primary">
        <Spinner className="[&_svg]:size-7" />
      </div>
    );
  }

  // Filas de la ficha técnica: la unión de las claves de todos los productos.
  const attrRows = new Map<string, string>();
  for (const p of data) for (const a of p.attributes) attrRows.set(a.key, a.label);
  const value = (productIndex: number, key: string) =>
    data[productIndex]?.attributes.find((a) => a.key === key)?.display ?? "—";

  return (
    <div className="container-page py-6 md:py-10">
      <title>Comparar · Ecológica</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold md:text-3xl">Comparar productos</h1>
        <Button variant="ghost" onClick={() => compareList.clear()}>
          Vaciar comparador
        </Button>
      </div>
      <div className="mt-6 overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr>
              <th className="w-40 p-3 text-left align-bottom text-muted-foreground">
                <span className="sr-only">Característica</span>
              </th>
              {data.map((p) => (
                <th key={p.id} scope="col" className="p-3 text-left align-top font-normal">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => compareList.remove(p.id)}
                      aria-label={`Quitar ${p.title} del comparador`}
                      className="absolute top-1 right-1 z-10 cursor-pointer rounded-full bg-card/90 p-1 shadow-xs hover:bg-muted"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                    <Link to={productPath(p)} className="block overflow-hidden rounded-md">
                      <ProductPhoto cover={p.images[0] ?? null} alt={p.title ?? ""} sizes="200px" />
                    </Link>
                    <Link
                      to={productPath(p)}
                      className="mt-2 line-clamp-2 font-semibold hover:underline"
                    >
                      {p.title}
                    </Link>
                    <p className="mt-1 text-lg font-bold tabular">
                      {p.price ? formatPrice(p.price) : "—"}
                    </p>
                    {p.max_quantity > 0 ? (
                      <Button
                        size="sm"
                        className="mt-2"
                        onClick={() => {
                          cart.add(p.id, 1, p.max_quantity);
                          toast.success("Agregado al carrito", {
                            action: { label: "Ver carrito", onClick: () => navigate("/carrito") },
                          });
                        }}
                      >
                        <ShoppingCart aria-hidden="true" /> Agregar
                      </Button>
                    ) : null}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            <tr>
              <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                Estado
              </th>
              {data.map((p) => (
                <td key={p.id} className="p-3">
                  <ConditionBadge condition={p.condition} />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                Disponibilidad
              </th>
              {data.map((p) => (
                <td key={p.id} className="p-3">
                  <StockBadge stock={p.stock} inStock={p.in_stock} />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                Funcionamiento
              </th>
              {data.map((p) => (
                <td key={p.id} className="p-3">
                  {p.functional_status
                    ? FUNCTIONAL_LABELS[p.functional_status as FunctionalStatus]
                    : "—"}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                Garantía
              </th>
              {data.map((p) => (
                <td key={p.id} className="p-3">
                  {p.warranty_months
                    ? `${p.warranty_months} ${p.warranty_months === 1 ? "mes" : "meses"}`
                    : "—"}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                Opiniones
              </th>
              {data.map((p) => (
                <td key={p.id} className="p-3">
                  {p.rating_count ? (
                    <RatingStars value={p.rating_avg} count={p.rating_count} />
                  ) : (
                    "—"
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                Marca
              </th>
              {data.map((p) => (
                <td key={p.id} className="p-3">
                  {p.brand ?? "—"}
                </td>
              ))}
            </tr>
            {[...attrRows.entries()].map(([key, label]) => (
              <tr key={key}>
                <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                  {label}
                </th>
                {data.map((p, i) => (
                  <td key={p.id} className="p-3">
                    {value(i, key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
