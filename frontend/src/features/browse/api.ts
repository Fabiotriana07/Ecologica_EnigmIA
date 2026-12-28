import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/auth-context";
import type { ListingFilters } from "@/features/search/filters";
import { filtersToQuery } from "@/features/search/filters";
import { api } from "@/lib/api";
import type { City, Impact, ListingDetail, ListingPage, PublicListingCard } from "@/types";

export const browseKeys = {
  all: ["public-listings"] as const,
  list: (query: Record<string, unknown>, userId: number | null) =>
    [...browseKeys.all, "list", query, userId] as const,
  detail: (id: number, userId: number | null) => [...browseKeys.all, "detail", id, userId] as const,
  similar: (id: number) => [...browseKeys.all, "similar", id] as const,
  impact: ["impact"] as const,
};

/** El usuario forma parte de la clave porque cambia is_favorite y los permisos. */
function useViewerId() {
  const { user, status } = useAuth();
  return { userId: user?.id ?? null, ready: status !== "loading" };
}

export function useListings(filters: ListingFilters, opts: { enabled?: boolean } = {}) {
  const { userId, ready } = useViewerId();
  const query = filtersToQuery(filters);
  return useQuery({
    queryKey: browseKeys.list(query, userId),
    queryFn: ({ signal }) => api<ListingPage>("/listings", { query, signal }),
    placeholderData: keepPreviousData,
    enabled: ready && (opts.enabled ?? true),
  });
}

export function useListing(id: number | null) {
  const { userId, ready } = useViewerId();
  return useQuery({
    queryKey: browseKeys.detail(id ?? 0, userId),
    queryFn: () => api<ListingDetail>(`/listings/${id}`),
    enabled: ready && id !== null,
    staleTime: 60_000,
  });
}

export function useSimilar(id: number | null) {
  return useQuery({
    queryKey: browseKeys.similar(id ?? 0),
    queryFn: () => api<PublicListingCard[]>(`/listings/${id}/similar`),
    enabled: id !== null,
    staleTime: 5 * 60_000,
  });
}

export function useImpact() {
  return useQuery({
    queryKey: browseKeys.impact,
    queryFn: () => api<Impact>("/stats/impact"),
    staleTime: 10 * 60_000,
  });
}

export function useCity(id: number | null | undefined) {
  return useQuery({
    queryKey: ["city", id],
    queryFn: () => api<City>(`/locations/cities/${id}`),
    enabled: Boolean(id),
    staleTime: Infinity,
  });
}
