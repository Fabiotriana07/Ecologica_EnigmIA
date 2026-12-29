import { SearchX, SlidersHorizontal, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { CategoryIcon } from "@/components/common/CategoryIcon";
import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState } from "@/components/common/States";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useProducts } from "@/features/products/api";
import { findCategory, useCategories } from "@/features/catalog/api";
import { renderFavorite } from "@/features/favorites/favorite-action";
import { ProductGrid } from "@/features/products/components/ProductGrid";
import { ActiveFilterChips } from "@/features/search/ActiveFilterChips";
import { FilterPanel } from "@/features/search/FilterPanel";
import {
  countActiveFilters,
  EMPTY_FILTERS,
  filtersToSearchParams,
  parseFilters,
  type ProductFilters,
} from "@/features/search/filters";
import { ApiError } from "@/lib/api";
import { SORT_LABELS, type SortOption } from "@/lib/constants";
import { pluralize } from "@/lib/format";
import NotFoundPage from "@/pages/NotFoundPage";

export default function ExplorePage() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const filters = useMemo(() => parseFilters(params, slug), [params, slug]);
  const query = useProducts(filters);
  const { data: tree } = useCategories();
  const found = findCategory(tree, { slug });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState<ProductFilters>(filters);

  if (slug && tree && !found) return <NotFoundPage />;
  if (query.error instanceof ApiError && query.error.status === 404) return <NotFoundPage />;

  function pathFor(category: string | undefined, next: ProductFilters) {
    const qs = filtersToSearchParams(next).toString();
    const base = category ? `/categoria/${category}` : "/explorar";
    return qs ? `${base}?${qs}` : base;
  }

  function apply(next: ProductFilters) {
    if (next.category !== slug) {
      navigate(pathFor(next.category, { ...next, attrs: {} }));
      return;
    }
    setParams(filtersToSearchParams(next));
  }

  function update(patch: Partial<ProductFilters>) {
    apply({ ...filters, ...patch, page: patch.page ?? 1 });
  }

  function clearAll() {
    apply({ ...EMPTY_FILTERS, q: filters.q, category: slug, sort: filters.sort });
  }

  const activeCount = countActiveFilters(filters);
  const category = found?.category;
  const parent = found?.parent;
  const data = query.data;
  const onlyOffers = Boolean(filters.on_sale && !filters.q && !category);
  const title = filters.q
    ? `Resultados para «${filters.q}»`
    : category
      ? category.name
      : onlyOffers
        ? "Ofertas"
        : "Todos los productos";

  return (
    <div className="container-page pb-12">
      <title>{`${category ? category.name : filters.q ? filters.q : onlyOffers ? "Ofertas" : "Productos"} · Ecológica`}</title>

      <header className="pt-6 pb-5 md:pt-8">
        {category ? (
          <Breadcrumb className="mb-3">
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link to="/explorar">Explorar</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              {parent ? (
                <>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbLink asChild>
                      <Link to={`/categoria/${parent.slug}`}>{parent.name}</Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                </>
              ) : null}
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{category.name}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        ) : null}
        <div className="flex items-center gap-3">
          {onlyOffers ? (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-destructive text-white">
              <Tag className="size-6" strokeWidth={1.75} aria-hidden="true" />
            </span>
          ) : null}
          {category ? (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
              <CategoryIcon
                icon={category.icon}
                className="size-6"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </span>
          ) : null}
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold md:text-3xl">{title}</h1>
            {category?.description && !filters.q ? (
              <p className="mt-0.5 text-sm text-muted-foreground md:text-base">
                {category.description}
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="hidden lg:block" aria-label="Filtros">
          <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto pr-2 pb-6">
            <FilterPanel filters={filters} onChange={update} />
          </div>
        </aside>

        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {data ? pluralize(data.total, "resultado", "resultados") : "Buscando…"}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                className="lg:hidden"
                onClick={() => {
                  setDraft(filters);
                  setSheetOpen(true);
                }}
              >
                <SlidersHorizontal aria-hidden="true" />
                Filtros
                {activeCount ? (
                  <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular">
                    {activeCount}
                  </span>
                ) : null}
              </Button>
              <Select value={filters.sort} onValueChange={(v) => update({ sort: v as SortOption })}>
                <SelectTrigger className="h-10 w-[11.5rem] bg-card" aria-label="Ordenar por">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  {(Object.keys(SORT_LABELS) as SortOption[])
                    .filter((s) => s !== "relevance" || filters.q)
                    .map((s) => (
                      <SelectItem key={s} value={s}>
                        {SORT_LABELS[s]}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="mb-5">
            <ActiveFilterChips filters={filters} onChange={update} onClear={clearAll} />
          </div>

          {query.isError ? (
            <ErrorState onRetry={() => query.refetch()} />
          ) : data && data.items.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title={
                filters.q
                  ? `No encontramos resultados para «${filters.q}»`
                  : "No hay productos con estos filtros"
              }
              description="Prueba con menos filtros, otra palabra o una categoría más general."
              action={
                activeCount || filters.q ? (
                  <Button
                    variant="outline"
                    onClick={() => navigate(slug ? `/categoria/${slug}` : "/explorar")}
                  >
                    Quitar filtros y búsqueda
                  </Button>
                ) : (
                  <Button asChild>
                    <Link to="/explorar">Ver todo el catálogo</Link>
                  </Button>
                )
              }
            />
          ) : (
            <>
              <ProductGrid
                items={data?.items}
                loading={query.isPending}
                dimmed={query.isPlaceholderData}
                renderAction={renderFavorite}
              />
              {data ? (
                <Pagination
                  className="mt-10"
                  page={data.page}
                  pages={data.pages}
                  onChange={(page) => {
                    update({ page });
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              ) : null}
            </>
          )}
        </div>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="flex max-h-[90dvh] flex-col rounded-t-xl p-0">
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle>Filtros</SheetTitle>
            <SheetDescription className="sr-only">Ajusta los filtros de búsqueda</SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 py-5">
            <FilterPanel
              filters={draft}
              categoryLinks={false}
              onChange={(patch) => setDraft((d) => ({ ...d, ...patch, page: 1 }))}
            />
          </div>
          <SheetFooter className="flex-row gap-2 border-t px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            <Button
              variant="ghost"
              className="flex-1"
              onClick={() => setDraft({ ...EMPTY_FILTERS, q: filters.q, category: draft.category })}
            >
              Limpiar
            </Button>
            <Button
              className="flex-[2]"
              onClick={() => {
                setSheetOpen(false);
                apply(draft);
              }}
            >
              Ver resultados
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
