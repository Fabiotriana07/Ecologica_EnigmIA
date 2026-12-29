import { ArrowRight, Lock, ShoppingCart, Trash2, Truck } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { QuantityStepper } from "@/components/common/QuantityStepper";
import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/features/auth/auth-context";
import { cart, useCartLines } from "@/features/cart/cart";
import { ProductPhoto } from "@/features/products/components/ProductPhoto";
import { useAddresses, useQuote, useShippingCities } from "@/features/shop/api";
import { formatPrice } from "@/lib/format";
import { productPath } from "@/lib/paths";
import { cn } from "@/lib/utils";

export default function CartPage() {
  const lines = useCartLines();
  const navigate = useNavigate();
  const { status } = useAuth();
  const { data: addresses } = useAddresses();
  const { data: cities } = useShippingCities();
  const defaultCity = addresses?.find((a) => a.is_default)?.city.id ?? null;
  const [chosenCity, setChosenCity] = useState<number | null>(null);
  const cityId = chosenCity ?? defaultCity;
  const quote = useQuote(lines, cityId);

  if (!lines.length) {
    return (
      <div className="container-page py-10 md:py-14">
        <title>Carrito · Ecológica</title>
        <EmptyState
          icon={ShoppingCart}
          title="Tu carrito está vacío"
          description="Explora la tienda y agrega lo que te guste."
          action={
            <Button asChild>
              <Link to="/explorar">Explorar productos</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const q = quote.data;
  const byId = new Map(q?.lines.map((l) => [l.product_id, l]) ?? []);

  return (
    <div className="container-page py-6 md:py-10">
      <title>Carrito · Ecológica</title>
      <h1 className="text-2xl font-bold md:text-3xl">Tu carrito</h1>
      {quote.isError ? <ErrorState className="mt-6" onRetry={() => quote.refetch()} /> : null}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10">
        <ul
          className={cn(
            "divide-y rounded-xl border bg-card",
            quote.isPlaceholderData && "opacity-70",
          )}
        >
          {lines.map((line) => {
            const info = byId.get(line.product_id);
            return (
              <li key={line.product_id} className="flex gap-4 p-4">
                <Link
                  to={info ? productPath({ id: line.product_id, slug: info.slug }) : "#"}
                  className="w-24 shrink-0 overflow-hidden rounded-md sm:w-28"
                >
                  <ProductPhoto cover={info?.cover} alt={info?.title ?? ""} sizes="112px" />
                </Link>
                <div className="min-w-0 flex-1">
                  {info ? (
                    <Link
                      to={productPath({ id: line.product_id, slug: info.slug })}
                      className="line-clamp-2 font-medium hover:underline"
                    >
                      {info.title}
                    </Link>
                  ) : (
                    <span className="inline-block h-4 w-40 animate-pulse rounded bg-muted" />
                  )}
                  {info ? (
                    <p className="mt-1 text-sm text-muted-foreground tabular">
                      {formatPrice(info.unit_price)} c/u
                    </p>
                  ) : null}
                  {info?.issue ? (
                    <p className="mt-1 text-sm font-medium text-destructive">{info.issue}</p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    {info && info.max_quantity > 0 ? (
                      <QuantityStepper
                        size="sm"
                        value={Math.min(line.quantity, info.max_quantity)}
                        max={info.max_quantity}
                        onChange={(v) => cart.setQuantity(line.product_id, v, info.max_quantity)}
                      />
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-2">
                      {info && !info.issue ? (
                        <span className="font-semibold tabular">
                          {formatPrice(info.line_total)}
                        </span>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Quitar ${info?.title ?? "producto"} del carrito`}
                        onClick={() => cart.remove(line.product_id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border bg-card p-5 shadow-(--shadow-card)">
            <h2 className="text-lg font-bold">Resumen</h2>
            <div className="mt-4">
              <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Truck className="size-4 text-primary" aria-hidden="true" /> Ciudad de entrega
              </p>
              <Select
                value={cityId ? String(cityId) : ""}
                onValueChange={(v) => setChosenCity(Number(v))}
              >
                <SelectTrigger className="h-10 w-full bg-card" aria-label="Ciudad de entrega">
                  <SelectValue placeholder="Elige tu ciudad" />
                </SelectTrigger>
                <SelectContent>
                  {cities?.map((c) => (
                    <SelectItem key={c.city.id} value={String(c.city.id)}>
                      {c.city.name}, {c.city.department}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt>
                  Subtotal ({q?.item_count ?? 0} {q?.item_count === 1 ? "producto" : "productos"})
                </dt>
                <dd className="tabular">{q ? formatPrice(q.subtotal) : "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Envío</dt>
                <dd className="tabular">
                  {q?.shipping
                    ? q.shipping.price
                      ? formatPrice(q.shipping.price)
                      : "Gratis"
                    : cityId
                      ? "Sin cobertura"
                      : "Elige ciudad"}
                </dd>
              </div>
              <div className="flex justify-between border-t pt-3 text-base font-bold">
                <dt>Total</dt>
                <dd className="tabular">{q ? formatPrice(q.total) : "—"}</dd>
              </div>
            </dl>
            {q?.issues.length ? (
              <ul className="mt-3 space-y-1 rounded-md bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {q.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            ) : null}
            <Button
              size="lg"
              className="mt-5 w-full"
              disabled={!q || q.item_count === 0 || q.lines.some((l) => l.issue !== null)}
              onClick={() =>
                navigate(status === "authenticated" ? "/checkout" : "/ingresar?next=%2Fcheckout")
              }
            >
              {quote.isFetching && !q ? <Spinner label="Calculando" /> : null}
              Continuar con la compra <ArrowRight aria-hidden="true" />
            </Button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="size-3.5" aria-hidden="true" /> Pago seguro con Wompi
            </p>
          </div>
          <Button asChild variant="ghost" className="w-full">
            <Link to="/explorar">Seguir comprando</Link>
          </Button>
        </aside>
      </div>
    </div>
  );
}
