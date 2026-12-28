import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/auth-context";
import { browseKeys } from "@/features/browse/api";
import { chatKeys } from "@/features/chat/api";
import { listingKeys } from "@/features/listings/api";
import { notificationKeys } from "@/features/notifications/api";
import { api } from "@/lib/api";
import type { Sale, SalePage } from "@/types";

export const saleKeys = {
  all: ["sales"] as const,
  list: (role: "seller" | "buyer", page: number) => [...saleKeys.all, role, page] as const,
};

export function useMySales(role: "seller" | "buyer", page: number) {
  const { status } = useAuth();
  return useQuery({
    queryKey: saleKeys.list(role, page),
    queryFn: () =>
      api<SalePage>(role === "seller" ? "/me/sales" : "/me/purchases", { query: { page } }),
    enabled: status === "authenticated",
    placeholderData: keepPreviousData,
  });
}

export function useMarkSold() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      listingId,
      buyerId,
      finalPrice,
    }: {
      listingId: number;
      buyerId: number | null;
      finalPrice: number;
    }) =>
      api<Sale>(`/listings/${listingId}/mark-sold`, {
        method: "POST",
        body: { buyer_id: buyerId, final_price: finalPrice },
      }),
    onSuccess: () => {
      for (const key of [
        listingKeys.mine(),
        browseKeys.all,
        chatKeys.all,
        saleKeys.all,
        ["impact"],
      ]) {
        void qc.invalidateQueries({ queryKey: key });
      }
      void qc.invalidateQueries({ queryKey: notificationKeys.counters });
    },
  });
}

export function useCreateReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      saleId,
      rating,
      comment,
    }: {
      saleId: number;
      rating: number;
      comment?: string;
    }) =>
      api(`/sales/${saleId}/reviews`, {
        method: "POST",
        body: { rating, comment: comment || null },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: saleKeys.all });
      void qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}
