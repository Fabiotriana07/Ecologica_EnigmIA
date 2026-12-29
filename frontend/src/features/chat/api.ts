import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useAuth } from "@/features/auth/auth-context";
import { notificationKeys } from "@/features/notifications/api";
import { api } from "@/lib/api";
import type { ConversationPage, ConversationSummary } from "@/types";

export const chatKeys = {
  all: ["chat"] as const,
  list: (scope: "customer" | "staff", query: Record<string, unknown> = {}) =>
    [...chatKeys.all, scope, "list", query] as const,
  detail: (scope: "customer" | "staff", id: number) =>
    [...chatKeys.all, scope, "detail", id] as const,
};

export function useConversations() {
  const { status } = useAuth();
  return useQuery({
    queryKey: chatKeys.list("customer"),
    queryFn: () => api<ConversationPage>("/conversations", { query: { page_size: 50 } }),
    enabled: status === "authenticated",
    refetchInterval: 15_000,
  });
}

export function useConversation(id: number | null) {
  return useQuery({
    queryKey: chatKeys.detail("customer", id ?? 0),
    queryFn: () => api<ConversationSummary>(`/conversations/${id}`),
    enabled: id !== null,
  });
}

/** Invalida bandejas y contadores después de leer o enviar. Estable entre renders. */
export function useRefreshChat() {
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries({ queryKey: chatKeys.all });
    void qc.invalidateQueries({ queryKey: notificationKeys.counters });
  }, [qc]);
}

export function useStartConversation() {
  const refresh = useRefreshChat();
  return useMutation({
    mutationFn: (body: {
      product_id?: number;
      order_code?: string;
      subject?: string;
      message: string;
    }) => api<ConversationSummary>("/conversations", { method: "POST", body }),
    onSuccess: () => refresh(),
  });
}
