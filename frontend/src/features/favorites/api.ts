import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import { useAuth } from "@/features/auth/auth-context";
import { browseKeys } from "@/features/browse/api";
import { api } from "@/lib/api";
import type { ListingDetail, ListingPage, PublicListingCard } from "@/types";

export const favoriteKeys = {
  all: ["favorites"] as const,
  page: (page: number) => [...favoriteKeys.all, page] as const,
};

const PENDING_KEY = "eco:pending-favorite";

export function setPendingFavorite(listingId: number) {
  try {
    sessionStorage.setItem(PENDING_KEY, String(listingId));
  } catch {
    // ignorar
  }
}

export function takePendingFavorite(): number | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

/** Actualiza is_favorite en todas las listas y detalles cacheados (sin volver a pedirlos). */
function patchCaches(qc: QueryClient, listingId: number, value: boolean) {
  qc.setQueriesData({ queryKey: browseKeys.all }, (old: unknown) => {
    if (!old || typeof old !== "object") return old;
    const mark = (card: PublicListingCard) =>
      card.id === listingId ? { ...card, is_favorite: value } : card;
    if (Array.isArray(old)) return (old as PublicListingCard[]).map(mark);
    if ("items" in old) {
      const page = old as ListingPage;
      return { ...page, items: page.items.map(mark) };
    }
    const detail = old as ListingDetail;
    if (detail.id === listingId && detail.is_favorite !== value) {
      return {
        ...detail,
        is_favorite: value,
        favorites_count: Math.max(0, detail.favorites_count + (value ? 1 : -1)),
      };
    }
    return old;
  });
}

export function useToggleFavorite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, value }: { id: number; value: boolean }) =>
      api<void>(`/listings/${id}/favorite`, { method: value ? "PUT" : "DELETE" }),
    onMutate: ({ id, value }) => patchCaches(qc, id, value),
    onError: (_err, { id, value }) => patchCaches(qc, id, !value),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: favoriteKeys.all });
    },
  });
}

export function useMyFavorites(page: number) {
  const { status } = useAuth();
  return useQuery({
    queryKey: favoriteKeys.page(page),
    queryFn: () => api<ListingPage>("/me/favorites", { query: { page, page_size: 24 } }),
    enabled: status === "authenticated",
    placeholderData: keepPreviousData,
  });
}
