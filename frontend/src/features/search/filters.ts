import type { SortOption } from "@/lib/constants";

const CONDITIONS = ["new", "like_new", "good", "fair", "for_parts"] as const;
const FUNCTIONAL = ["working", "partially_working", "not_working"] as const;
const SORTS = [
  "relevance",
  "recent",
  "price_asc",
  "price_desc",
  "popular",
  "rating",
  "discount",
] as const;

export interface ProductFilters {
  q?: string;
  category?: string;
  price_min?: number;
  price_max?: number;
  condition: string[];
  functional_status: string[];
  brand?: string;
  in_stock?: boolean;
  with_warranty?: boolean;
  featured?: boolean;
  on_sale?: boolean;
  sort: SortOption;
  page: number;
  page_size?: number;
  /** attr_<clave>, attr_<clave>_min, attr_<clave>_max */
  attrs: Record<string, string>;
}

export const EMPTY_FILTERS: ProductFilters = {
  condition: [],
  functional_status: [],
  sort: "recent",
  page: 1,
  attrs: {},
};

function positiveInt(value: string | null): number | undefined {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

function list<T extends string>(value: string | null, allowed: readonly T[]): T[] {
  if (!value) return [];
  return value
    .split(",")
    .map((v) => v.trim())
    .filter((v): v is T => (allowed as readonly string[]).includes(v));
}

/** Lee los filtros de la URL ignorando valores inválidos (un enlace viejo nunca rompe la página). */
export function parseFilters(params: URLSearchParams, category?: string): ProductFilters {
  const sortRaw = params.get("sort") as SortOption | null;
  const q = params.get("q")?.trim().slice(0, 100) || undefined;
  const attrs: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    if (/^attr_[a-z][a-z0-9_]{1,45}$/.test(key) && value) attrs[key] = value.slice(0, 60);
  }
  return {
    q,
    category: category ?? (params.get("category") || undefined),
    price_min: positiveInt(params.get("price_min")),
    price_max: positiveInt(params.get("price_max")),
    condition: list(params.get("condition"), CONDITIONS),
    functional_status: list(params.get("functional_status"), FUNCTIONAL),
    brand: params.get("brand")?.trim().slice(0, 40) || undefined,
    in_stock: params.get("in_stock") === "true" ? true : undefined,
    with_warranty: params.get("with_warranty") === "true" ? true : undefined,
    featured: params.get("featured") === "true" ? true : undefined,
    on_sale: params.get("on_sale") === "true" ? true : undefined,
    sort: sortRaw && SORTS.includes(sortRaw) ? sortRaw : q ? "relevance" : "recent",
    page: positiveInt(params.get("page")) ?? 1,
    attrs: category ? attrs : {},
  };
}

/** Filtros → parámetros de URL (sin la categoría cuando va en la ruta). */
export function filtersToSearchParams(
  f: ProductFilters,
  opts: { includeCategory?: boolean } = {},
): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (opts.includeCategory && f.category) p.set("category", f.category);
  if (f.price_min) p.set("price_min", String(f.price_min));
  if (f.price_max) p.set("price_max", String(f.price_max));
  if (f.condition.length) p.set("condition", f.condition.join(","));
  if (f.functional_status.length) p.set("functional_status", f.functional_status.join(","));
  if (f.brand) p.set("brand", f.brand);
  if (f.in_stock) p.set("in_stock", "true");
  if (f.with_warranty) p.set("with_warranty", "true");
  if (f.featured) p.set("featured", "true");
  if (f.on_sale) p.set("on_sale", "true");
  const defaultSort = f.q ? "relevance" : "recent";
  if (f.sort !== defaultSort) p.set("sort", f.sort);
  if (f.page > 1) p.set("page", String(f.page));
  for (const [k, v] of Object.entries(f.attrs)) if (v) p.set(k, v);
  return p;
}

/** Filtros → query para la API. */
export function filtersToQuery(f: ProductFilters): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  const p = filtersToSearchParams(f, { includeCategory: true });
  for (const [k, v] of p.entries()) out[k] = v;
  if (!out.sort) out.sort = f.sort;
  if (f.page_size) out.page_size = f.page_size;
  return out;
}

/** Cuántos filtros (sin contar búsqueda, orden ni página) hay activos. */
export function countActiveFilters(f: ProductFilters): number {
  return (
    (f.price_min || f.price_max ? 1 : 0) +
    f.condition.length +
    f.functional_status.length +
    (f.brand ? 1 : 0) +
    (f.in_stock ? 1 : 0) +
    (f.with_warranty ? 1 : 0) +
    (f.featured ? 1 : 0) +
    (f.on_sale ? 1 : 0) +
    Object.keys(f.attrs).length
  );
}
