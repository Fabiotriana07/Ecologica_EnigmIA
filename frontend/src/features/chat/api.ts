import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useAuth } from "@/features/auth/auth-context";
import { browseKeys } from "@/features/browse/api";
import { listingKeys } from "@/features/listings/api";
import { notificationKeys } from "@/features/notifications/api";
import { api } from "@/lib/api";
import type {
  ConversationDetail,
  ConversationPage,
  InterestedBuyer,
  Offer,
  OwnerListing,
} from "@/types";

export const chatKeys = {
  all: ["chat"] as const,
  list: () => [...chatKeys.all, "list"] as const,
  detail: (id: number) => [...chatKeys.all, "detail", id] as const,
  interested: (listingId: number) => [...chatKeys.all, "interested", listingId] as const,
};

export function useConversations() {
  const { status } = useAuth();
  return useQuery({
    queryKey: chatKeys.list(),
    queryFn: () => api<ConversationPage>("/conversations", { query: { page_size: 48 } }),
    enabled: status === "authenticated",
    refetchInterval: 15_000,
  });
}

export function useConversation(id: number | null) {
  return useQuery({
    queryKey: chatKeys.detail(id ?? 0),
    queryFn: () => api<ConversationDetail>(`/conversations/${id}`),
    enabled: id !== null,
    refetchInterval: 15_000,
  });
}

/** Invalida todo lo que cambia con un mensaje, oferta o reserva. */
export function useRefreshChat() {
  const qc = useQueryClient();
  // Estable entre renders: se usa como dependencia de efectos.
  return useCallback(
    (conversationId?: number) => {
      void qc.invalidateQueries({ queryKey: chatKeys.list() });
      if (conversationId) {
        void qc.invalidateQueries({ queryKey: chatKeys.detail(conversationId) });
      }
      void qc.invalidateQueries({ queryKey: notificationKeys.counters });
    },
    [qc],
  );
}

export function useStartConversation() {
  const refresh = useRefreshChat();
  return useMutation({
    mutationFn: (body: { listing_id: number; message: string }) =>
      api<ConversationDetail>("/conversations", { method: "POST", body }),
    onSuccess: (conv) => refresh(conv.id),
  });
}

export function useCreateOffer() {
  const refresh = useRefreshChat();
  return useMutation({
    mutationFn: ({
      listingId,
      amount,
      message,
    }: {
      listingId: number;
      amount: number;
      message?: string;
    }) =>
      api<{ conversation_id: number; offer: Offer }>(`/listings/${listingId}/offers`, {
        method: "POST",
        body: { amount, message: message || null },
      }),
    onSuccess: (res) => refresh(res.conversation_id),
  });
}

export function useOfferAction() {
  const qc = useQueryClient();
  const refresh = useRefreshChat();
  return useMutation({
    mutationFn: ({
      offerId,
      action,
    }: {
      offerId: number;
      action: "accept" | "reject" | "withdraw";
    }) => api<Offer>(`/offers/${offerId}/${action}`, { method: "POST" }),
    onSuccess: (offer) => {
      refresh(offer.conversation_id);
      void qc.invalidateQueries({ queryKey: listingKeys.mine() });
      void qc.invalidateQueries({ queryKey: browseKeys.all });
    },
  });
}

export function useReservation() {
  const qc = useQueryClient();
  const refresh = useRefreshChat();
  return useMutation({
    mutationFn: ({
      listingId,
      action,
      buyerId,
    }: {
      listingId: number;
      action: "reserve" | "unreserve";
      buyerId?: number;
      conversationId?: number;
    }) =>
      api<OwnerListing>(`/listings/${listingId}/${action}`, {
        method: "POST",
        body: action === "reserve" ? { buyer_id: buyerId ?? null } : undefined,
      }),
    onSuccess: (listing, vars) => {
      refresh(vars.conversationId);
      qc.setQueryData(listingKeys.mineDetail(listing.id), listing);
      void qc.invalidateQueries({ queryKey: [...listingKeys.mine(), "list"] });
      void qc.invalidateQueries({ queryKey: browseKeys.all });
    },
  });
}

export function useInterested(listingId: number | null) {
  return useQuery({
    queryKey: chatKeys.interested(listingId ?? 0),
    queryFn: () => api<InterestedBuyer[]>(`/listings/${listingId}/interested`),
    enabled: listingId !== null,
  });
}

export function markConversationRead(id: number) {
  return api<void>(`/conversations/${id}/read`, { method: "POST" });
}
