import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/auth-context";
import type { ProductFilters } from "@/features/search/filters";
import { filtersToQuery } from "@/features/search/filters";
import { api } from "@/lib/api";
import type { Impact, ProductCardData, ProductDetail, ProductPage, ReviewPage } from "@/types";

export const productKeys = {
  all: ["products"] as const,
  list: (query: Record<string, unknown>, userId: number | null) =>
    [...productKeys.all, "list", query, userId] as const,
  detail: (id: number, userId: number | null) =>
    [...productKeys.all, "detail", id, userId] as const,
  similar: (id: number) => [...productKeys.all, "similar", id] as const,
  reviews: (id: number, page: number) => [...productKeys.all, "reviews", id, page] as const,
  compare: (ids: number[]) => [...productKeys.all, "compare", ids] as const,
  impact: ["impact"] as const,
};

/** El usuario forma parte de la clave porque cambia is_favorite. */
function useViewerId() {
  const { user, status } = useAuth();
  return { userId: user?.id ?? null, ready: status !== "loading" };
}

export function useProducts(filters: ProductFilters, opts: { enabled?: boolean } = {}) {
  const { userId, ready } = useViewerId();
  const query = filtersToQuery(filters);
  return useQuery({
    queryKey: productKeys.list(query, userId),
    queryFn: ({ signal }) => api<ProductPage>("/products", { query, signal }),
    placeholderData: keepPreviousData,
    enabled: ready && (opts.enabled ?? true),
  });
}

export function useProduct(id: number | null) {
  const { userId, ready } = useViewerId();
  return useQuery({
    queryKey: productKeys.detail(id ?? 0, userId),
    queryFn: () => api<ProductDetail>(`/products/${id}`),
    enabled: ready && id !== null,
    staleTime: 60_000,
  });
}

export function useSimilar(id: number | null) {
  return useQuery({
    queryKey: productKeys.similar(id ?? 0),
    queryFn: () => api<ProductCardData[]>(`/products/${id}/similar`),
    enabled: id !== null,
    staleTime: 5 * 60_000,
  });
}

export function useProductReviews(id: number | null, page = 1) {
  return useQuery({
    queryKey: productKeys.reviews(id ?? 0, page),
    queryFn: () => api<ReviewPage>(`/products/${id}/reviews`, { query: { page, page_size: 5 } }),
    enabled: id !== null,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useCompare(ids: number[]) {
  return useQuery({
    queryKey: productKeys.compare(ids),
    queryFn: () => api<ProductDetail[]>("/products/compare", { query: { ids: ids.join(",") } }),
    enabled: ids.length > 0,
  });
}

export function useImpact() {
  return useQuery({
    queryKey: productKeys.impact,
    queryFn: () => api<Impact>("/stats/impact"),
    staleTime: 10 * 60_000,
  });
}
