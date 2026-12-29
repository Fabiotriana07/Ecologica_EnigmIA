import {
  ArrowLeftRight,
  BadgeCheck,
  MessageCircle,
  PackageCheck,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Truck,
} from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import { RatingStars } from "@/components/common/RatingStars";
import { QuantityStepper } from "@/components/common/QuantityStepper";
import { ErrorState, FullPageSpinner } from "@/components/common/States";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cart } from "@/features/cart/cart";
import { AskStoreDialog } from "@/features/chat/components/AskStoreDialog";
import { FavoriteButton } from "@/features/favorites/FavoriteButton";
import { renderFavorite } from "@/features/favorites/favorite-action";
import { useProduct, useProductReviews, useSimilar } from "@/features/products/api";
import { ConditionBadge, FunctionalBadge, StockBadge } from "@/features/products/components/badges";
import { Gallery } from "@/features/products/components/Gallery";
import { ProductGrid } from "@/features/products/components/ProductGrid";
import { compareList, useCompareIds } from "@/features/products/compare";
import { useShippingCities } from "@/features/shop/api";
import { ApiError } from "@/lib/api";
import { CONDITION_DESCRIPTIONS, type Condition } from "@/lib/constants";
import { discountPercent, formatDate, formatNumber, formatPrice } from "@/lib/format";
import { productPath } from "@/lib/paths";
import { cn } from "@/lib/utils";
import NotFoundPage from "@/pages/NotFoundPage";
import type { ProductDetail } from "@/types";

function share(product: ProductDetail) {
  const url = window.location.origin + productPath(product);
  if (navigator.share) {
    navigator.share({ title: product.title ?? "", url }).catch(() => undefined);
  } else {
    void navigator.clipboard.writeText(url).then(() => toast.success("Enlace copiado"));
  }
}

function ShippingEstimate() {
  const { data: cities } = useShippingCities();
  const [cityId, setCityId] = useState<string>("");
  const selected = cities?.find((c) => String(c.city.id) === cityId);
  if (!cities?.length) return null;
  return (
    <div className="rounded-lg border p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Truck className="size-4 text-primary" aria-hidden="true" /> Envío a domicilio
      </p>
      <Select value={cityId} onValueChange={setCityId}>
        <SelectTrigger className="mt-3 h-10 w-full bg-card" aria-label="Ciudad de entrega">
          <SelectValue placeholder="Elige tu ciudad para ver el costo" />
        </SelectTrigger>
        <SelectContent>
          {cities.map((c) => (
            <SelectItem key={c.city.id} value={String(c.city.id)}>
              {c.city.name}, {c.city.department}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {selected ? (
        <p className="mt-2 text-sm">
          <strong className="tabular">
            {selected.price ? formatPrice(selected.price) : "Gratis"}
          </strong>{" "}
          · llega en {selected.days_min}–{selected.days_max} días hábiles
        </p>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          Llegamos a {formatNumber(cities.length)} ciudades.
        </p>
      )}
    </div>
  );
}

function BuyBox({ product }: { product: ProductDetail }) {
  const navigate = useNavigate();
  const [quantity, setQuantity] = useState(1);
  const compareIds = useCompareIds();
  const comparing = compareIds.includes(product.id);
  const discount = discountPercent(product.price, product.compare_at_price);
  const canBuy = product.max_quantity > 0 && Boolean(product.price);

  function add(goToCart: boolean) {
    cart.add(product.id, quantity, product.max_quantity);
    if (goToCart) {
      navigate("/carrito");
      return;
    }
    toast.success("Agregado al carrito", {
      action: { label: "Ver carrito", onClick: () => navigate("/carrito") },
    });
  }

  function toggleCompare() {
    const result = compareList.toggle(product.id);
    if (result === "full") toast.error("Puedes comparar hasta 4 productos.");
    else if (result === "added")
      toast.success("Agregado al comparador", {
        action: { label: "Comparar", onClick: () => navigate("/comparar") },
      });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-5 shadow-(--shadow-card)">
        <div className="flex flex-wrap items-center gap-2">
          <ConditionBadge condition={product.condition} />
          <StockBadge stock={product.stock} inStock={product.in_stock} />
        </div>
        <h1 className="mt-3 text-2xl leading-tight font-bold break-words">{product.title}</h1>
        {product.brand || product.sku ? (
          <p className="mt-1 text-sm text-muted-foreground">
            {product.brand}
            {product.brand && product.sku ? " · " : ""}
            {product.sku ? `Ref. ${product.sku}` : ""}
          </p>
        ) : null}
        {product.rating_count > 0 ? (
          <a href="#resenas" className="mt-2 inline-flex hover:underline">
            <RatingStars value={product.rating_avg} count={product.rating_count} />
          </a>
        ) : null}

        <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="text-3xl font-bold tabular">
            {product.price ? formatPrice(product.price) : "Sin precio"}
          </p>
          {discount && product.compare_at_price ? (
            <>
              <p className="text-base text-muted-foreground tabular line-through">
                {formatPrice(product.compare_at_price)}
              </p>
              <span className="rounded-full bg-destructive px-2 py-0.5 text-xs font-bold text-white">
                −{discount} %
              </span>
            </>
          ) : null}
        </div>

        <ul className="mt-4 space-y-2 text-sm">
          {product.condition !== "new" ? (
            <li>
              <FunctionalBadge status={product.functional_status} />
            </li>
          ) : null}
          {product.warranty_months ? (
            <li className="flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
              Garantía de {product.warranty_months}{" "}
              {product.warranty_months === 1 ? "mes" : "meses"}
            </li>
          ) : null}
          <li className="flex items-center gap-1.5">
            <BadgeCheck className="size-4 text-primary" aria-hidden="true" />
            Revisado por nuestro equipo antes de enviarlo
          </li>
        </ul>

        {canBuy ? (
          <div className="mt-5 space-y-3">
            <div className="flex items-center gap-3">
              <QuantityStepper value={quantity} max={product.max_quantity} onChange={setQuantity} />
              <span className="text-xs text-muted-foreground">
                {product.max_quantity < 10
                  ? `${formatNumber(product.max_quantity)} disponibles`
                  : "Máximo 10 por pedido"}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button size="lg" onClick={() => add(true)}>
                Comprar ahora
              </Button>
              <Button size="lg" variant="outline" onClick={() => add(false)}>
                <ShoppingCart aria-hidden="true" /> Agregar al carrito
              </Button>
            </div>
          </div>
        ) : (
          <p className="mt-5 rounded-lg bg-muted px-4 py-3 text-sm">
            {product.status === "archived"
              ? "Este producto ya no está a la venta."
              : "Se agotó por ahora. Guárdalo en favoritos y te avisamos cuando vuelva."}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-1 border-t pt-3 text-sm">
          <FavoriteButton
            productId={product.id}
            isFavorite={Boolean(product.is_favorite)}
            variant="inline"
          />
          <button
            type="button"
            onClick={toggleCompare}
            aria-pressed={comparing}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 font-medium hover:bg-muted",
              comparing ? "text-primary" : "text-foreground",
            )}
          >
            <ArrowLeftRight className="size-4" aria-hidden="true" />
            {comparing ? "En el comparador" : "Comparar"}
          </button>
          <button
            type="button"
            onClick={() => share(product)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 font-medium text-foreground hover:bg-muted"
          >
            <Share2 className="size-4" aria-hidden="true" /> Compartir
          </button>
        </div>
      </div>

      <ShippingEstimate />

      <AskStoreDialog
        productId={product.id}
        about={`Sobre «${product.title}»`}
        trigger={(open) => (
          <Button variant="secondary" className="w-full" onClick={open}>
            <MessageCircle aria-hidden="true" /> Pregúntale a la tienda
          </Button>
        )}
      />
    </div>
  );
}

function Reviews({ product }: { product: ProductDetail }) {
  const [page, setPage] = useState(1);
  const { data } = useProductReviews(product.id, page);
  if (!data || data.summary.count === 0) {
    return (
      <section id="resenas" className="scroll-mt-24">
        <h2 className="text-xl font-bold">Opiniones</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Aún no hay opiniones. Solo pueden opinar quienes compraron y recibieron este producto.
        </p>
      </section>
    );
  }
  const { summary } = data;
  return (
    <section id="resenas" className="scroll-mt-24">
      <h2 className="text-xl font-bold">Opiniones de compradores</h2>
      <div className="mt-4 grid gap-6 md:grid-cols-[220px_1fr]">
        <div>
          <p className="text-4xl font-bold tabular">{summary.average.toFixed(1)}</p>
          <RatingStars value={summary.average} size="md" />
          <p className="mt-1 text-sm text-muted-foreground">
            {formatNumber(summary.count)} {summary.count === 1 ? "opinión" : "opiniones"}
          </p>
          <ul className="mt-3 space-y-1" aria-label="Distribución de calificaciones">
            {[5, 4, 3, 2, 1].map((star) => {
              const n = summary.stars[String(star) as unknown as number] ?? 0;
              const pct = summary.count ? Math.round((n / summary.count) * 100) : 0;
              return (
                <li key={star} className="flex items-center gap-2 text-xs">
                  <span className="w-3 tabular">{star}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full bg-highlight" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="w-8 text-right text-muted-foreground tabular">{pct} %</span>
                </li>
              );
            })}
          </ul>
        </div>
        <ul className="space-y-3">
          {data.items.map((r) => (
            <li key={r.id} className="rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <RatingStars value={r.rating} />
                <span className="text-xs text-muted-foreground">{formatDate(r.created_at)}</span>
              </div>
              {r.comment ? <p className="mt-2 text-[15px]">{r.comment}</p> : null}
              <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                <PackageCheck className="size-3.5 text-primary" aria-hidden="true" />
                {r.author_name} · compra verificada
              </p>
            </li>
          ))}
          {data.pages > 1 ? (
            <li className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Anteriores
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.pages}
                onClick={() => setPage(page + 1)}
              >
                Más opiniones
              </Button>
            </li>
          ) : null}
        </ul>
      </div>
    </section>
  );
}

export default function ProductPage() {
  const params = useParams();
  const navigate = useNavigate();
  const id = Number(params.id);
  const valid = Number.isInteger(id) && id > 0;
  const { data: product, isPending, error, refetch } = useProduct(valid ? id : null);
  const similar = useSimilar(valid ? id : null);

  // URL canónica con el slug actual.
  useEffect(() => {
    if (product && params.slug !== product.slug) {
      navigate(productPath(product), { replace: true });
    }
  }, [product, params.slug, navigate]);

  if (!valid) return <NotFoundPage />;
  if (isPending) return <FullPageSpinner />;
  if (error) {
    if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
    return (
      <div className="container-page py-12">
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  const title = product.title ?? "Producto";
  const specs = [
    ...(product.brand ? [{ key: "brand", label: "Marca", display: product.brand }] : []),
    ...(product.model ? [{ key: "model", label: "Modelo", display: product.model }] : []),
    ...(product.year ? [{ key: "year", label: "Año", display: String(product.year) }] : []),
    ...product.attributes.map((a) => ({ key: a.key, label: a.label, display: a.display })),
    ...(product.sku ? [{ key: "sku", label: "Referencia", display: product.sku }] : []),
  ];

  return (
    <div className="container-page pt-4 pb-28 md:pt-6 md:pb-12">
      <title>{`${title} · ${product.price ? formatPrice(product.price) : ""} · Ecológica`}</title>
      <meta name="description" content={(product.description ?? title).slice(0, 155)} />

      <Breadcrumb className="mb-4">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/">Inicio</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          {product.breadcrumbs.map((b) => (
            <Fragment key={b.id}>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link to={`/categoria/${b.slug}`}>{b.name}</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
            </Fragment>
          ))}
          <BreadcrumbSeparator className="hidden md:list-item" />
          <BreadcrumbItem className="hidden min-w-0 md:inline-flex">
            <BreadcrumbPage className="truncate">{title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-10">
        <div className="min-w-0 space-y-8">
          <Gallery images={product.images} title={title} icon={product.category.icon} />

          <div className="md:hidden">
            <BuyBox product={product} />
          </div>

          <Tabs defaultValue="description">
            {/* En pantallas angostas las pestañas se desplazan en lugar de desbordar la página. */}
            <div className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
              <TabsList>
                <TabsTrigger value="description">Descripción</TabsTrigger>
                <TabsTrigger value="specs">Especificaciones</TabsTrigger>
                <TabsTrigger value="warranty">Garantía y envío</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="description" className="mt-4 space-y-4">
              <p className="text-[15px] leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
              {product.condition ? (
                <p className="rounded-lg bg-muted/60 px-4 py-3 text-sm">
                  <strong className="font-semibold">Estado: </strong>
                  {CONDITION_DESCRIPTIONS[product.condition as Condition]}
                </p>
              ) : null}
              {product.fault_description ? (
                <p className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
                  <strong className="font-semibold">Detalle a tener en cuenta: </strong>
                  {product.fault_description}
                </p>
              ) : null}
            </TabsContent>
            <TabsContent value="specs" className="mt-4">
              {specs.length ? (
                <dl className="grid overflow-hidden rounded-lg border sm:grid-cols-2">
                  {specs.map((s) => (
                    <div
                      key={s.key}
                      className="flex items-baseline justify-between gap-4 border-b px-4 py-3 text-sm sm:odd:border-r"
                    >
                      <dt className="text-muted-foreground">{s.label}</dt>
                      <dd className="text-right font-medium">{s.display}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">Sin especificaciones registradas.</p>
              )}
            </TabsContent>
            <TabsContent value="warranty" className="mt-4 space-y-3 text-[15px]">
              <p className="flex gap-2">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                {product.warranty_months
                  ? `Tiene ${product.warranty_months} ${product.warranty_months === 1 ? "mes" : "meses"} de garantía desde la entrega. Si algo falla, escríbenos y lo revisamos.`
                  : "Este producto se vende sin garantía adicional; aplica la garantía legal."}{" "}
                <Link to="/ayuda/garantias" className="font-medium text-primary underline">
                  Cómo funciona la garantía
                </Link>
              </p>
              <p className="flex gap-2">
                <Truck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                Lo llevamos a tu casa. El costo y el tiempo dependen de tu ciudad.{" "}
                <Link to="/ayuda/envios" className="font-medium text-primary underline">
                  Ver envíos
                </Link>
              </p>
              <p className="flex gap-2">
                <RotateCcw className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                Tienes 5 días hábiles desde la entrega para retractarte de la compra.{" "}
                <Link to="/ayuda/devoluciones" className="font-medium text-primary underline">
                  Cambios y devoluciones
                </Link>
              </p>
            </TabsContent>
          </Tabs>

          <Reviews product={product} />
        </div>

        <aside className="hidden md:block">
          <div className="sticky top-24">
            <BuyBox product={product} />
          </div>
        </aside>
      </div>

      {similar.data && similar.data.length > 0 ? (
        <section className="mt-12">
          <h2 className="mb-4 text-xl font-bold">También te puede interesar</h2>
          <ProductGrid items={similar.data.slice(0, 4)} renderAction={renderFavorite} />
        </section>
      ) : null}

      {product.max_quantity > 0 && product.price ? (
        <div className="fixed inset-x-0 bottom-16 z-30 border-t bg-card/95 px-4 py-3 pb-safe backdrop-blur md:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs text-muted-foreground">{title}</p>
              <p className="text-lg font-bold tabular">{formatPrice(product.price)}</p>
            </div>
            <Button
              onClick={() => {
                cart.add(product.id, 1, product.max_quantity);
                toast.success("Agregado al carrito", {
                  action: { label: "Ver carrito", onClick: () => navigate("/carrito") },
                });
              }}
            >
              <ShoppingCart aria-hidden="true" /> Agregar
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
