import type { SortOption } from "@/lib/constants";

const CONDITIONS = ["like_new", "good", "fair", "for_parts"] as const;
const FUNCTIONAL = ["working", "partially_working", "not_working"] as const;
const DELIVERY = ["pickup", "seller_delivers", "shipping_agreed"] as const;
const SORTS = ["relevance", "recent", "price_asc", "price_desc", "popular"] as const;

export interface ListingFilters {
  q?: string;
  category?: string;
  department_id?: number;
  city_id?: number;
  price_min?: number;
  price_max?: number;
  condition: string[];
  functional_status: string[];
  delivery: string[];
  brand?: string;
  negotiable?: boolean;
  with_warranty?: boolean;
  sort: SortOption;
  page: number;
  page_size?: number;
  /** attr_<clave>, attr_<clave>_min, attr_<clave>_max */
  attrs: Record<string, string>;
}

export const EMPTY_FILTERS: ListingFilters = {
  condition: [],
  functional_status: [],
  delivery: [],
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
export function parseFilters(params: URLSearchParams, category?: string): ListingFilters {
  const sortRaw = params.get("sort") as SortOption | null;
  const q = params.get("q")?.trim().slice(0, 100) || undefined;
  const attrs: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    if (/^attr_[a-z][a-z0-9_]{1,45}$/.test(key) && value) attrs[key] = value.slice(0, 60);
  }
  return {
    q,
    category: category ?? (params.get("category") || undefined),
    department_id: positiveInt(params.get("department_id")),
    city_id: positiveInt(params.get("city_id")),
    price_min: positiveInt(params.get("price_min")),
    price_max: positiveInt(params.get("price_max")),
    condition: list(params.get("condition"), CONDITIONS),
    functional_status: list(params.get("functional_status"), FUNCTIONAL),
    delivery: list(params.get("delivery"), DELIVERY),
    brand: params.get("brand")?.trim().slice(0, 40) || undefined,
    negotiable: params.get("negotiable") === "true" ? true : undefined,
    with_warranty: params.get("with_warranty") === "true" ? true : undefined,
    sort: sortRaw && SORTS.includes(sortRaw) ? sortRaw : q ? "relevance" : "recent",
    page: positiveInt(params.get("page")) ?? 1,
    attrs: category ? attrs : {},
  };
}

/** Filtros → parámetros de URL (sin la categoría cuando va en la ruta). */
export function filtersToSearchParams(
  f: ListingFilters,
  opts: { includeCategory?: boolean } = {},
): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (opts.includeCategory && f.category) p.set("category", f.category);
  if (f.department_id) p.set("department_id", String(f.department_id));
  if (f.city_id) p.set("city_id", String(f.city_id));
  if (f.price_min) p.set("price_min", String(f.price_min));
  if (f.price_max) p.set("price_max", String(f.price_max));
  if (f.condition.length) p.set("condition", f.condition.join(","));
  if (f.functional_status.length) p.set("functional_status", f.functional_status.join(","));
  if (f.delivery.length) p.set("delivery", f.delivery.join(","));
  if (f.brand) p.set("brand", f.brand);
  if (f.negotiable) p.set("negotiable", "true");
  if (f.with_warranty) p.set("with_warranty", "true");
  const defaultSort = f.q ? "relevance" : "recent";
  if (f.sort !== defaultSort) p.set("sort", f.sort);
  if (f.page > 1) p.set("page", String(f.page));
  for (const [k, v] of Object.entries(f.attrs)) if (v) p.set(k, v);
  return p;
}

/** Filtros → query para la API. */
export function filtersToQuery(f: ListingFilters): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  const p = filtersToSearchParams(f, { includeCategory: true });
  for (const [k, v] of p.entries()) out[k] = v;
  if (!out.sort) out.sort = f.sort;
  if (f.page_size) out.page_size = f.page_size;
  return out;
}

/** Cuántos filtros (sin contar búsqueda, orden ni página) hay activos. */
export function countActiveFilters(f: ListingFilters): number {
  return (
    (f.department_id || f.city_id ? 1 : 0) +
    (f.price_min || f.price_max ? 1 : 0) +
    f.condition.length +
    f.functional_status.length +
    f.delivery.length +
    (f.brand ? 1 : 0) +
    (f.negotiable ? 1 : 0) +
    (f.with_warranty ? 1 : 0) +
    Object.keys(f.attrs).length
  );
}
