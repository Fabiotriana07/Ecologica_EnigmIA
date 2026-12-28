import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/auth-context";
import { api } from "@/lib/api";
import type { Counters, NotificationPage } from "@/types";

export const notificationKeys = {
  counters: ["counters"] as const,
  all: ["notifications"] as const,
  page: (page: number, unreadOnly: boolean) => [...notificationKeys.all, page, unreadOnly] as const,
};

/** Contadores del header: se refrescan cada 30 s solo con la pestaña visible. */
export function useCounters() {
  const { status } = useAuth();
  return useQuery({
    queryKey: notificationKeys.counters,
    queryFn: () => api<Counters>("/me/counters"),
    enabled: status === "authenticated",
    refetchInterval: 30_000,
    staleTime: 0,
  });
}

export function useNotifications(page: number, unreadOnly = false, enabled = true) {
  const { status } = useAuth();
  return useQuery({
    queryKey: notificationKeys.page(page, unreadOnly),
    queryFn: () =>
      api<NotificationPage>("/notifications", {
        query: { page, page_size: page === 0 ? 10 : 20, unread_only: unreadOnly || undefined },
      }),
    enabled: status === "authenticated" && enabled,
    placeholderData: keepPreviousData,
  });
}

function useRefreshNotifications() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: notificationKeys.all });
    void qc.invalidateQueries({ queryKey: notificationKeys.counters });
  };
}

export function useMarkNotificationRead() {
  const refresh = useRefreshNotifications();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/notifications/${id}/read`, { method: "POST" }),
    onSettled: refresh,
  });
}

export function useMarkAllRead() {
  const refresh = useRefreshNotifications();
  return useMutation({
    mutationFn: () => api<void>("/notifications/read-all", { method: "POST" }),
    onSettled: refresh,
  });
}
