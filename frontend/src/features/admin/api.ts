import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { browseKeys } from "@/features/browse/api";
import { catalogKeys } from "@/features/catalog/api";
import { api } from "@/lib/api";
import type {
  AdminCategory,
  AdminListing,
  AdminPage,
  AdminReport,
  AdminStats,
  AdminUser,
  AuditEntry,
} from "@/types";

type Query = Record<string, string | number | boolean | undefined | null>;

export const adminKeys = {
  all: ["admin"] as const,
  stats: () => [...adminKeys.all, "stats"] as const,
  list: (kind: string, query: Query) => [...adminKeys.all, kind, query] as const,
};

function useAdminList<T>(kind: string, path: string, query: Query) {
  return useQuery({
    queryKey: adminKeys.list(kind, query),
    queryFn: () => api<AdminPage<T>>(path, { query }),
    placeholderData: keepPreviousData,
  });
}

export const useAdminStats = () =>
  useQuery({ queryKey: adminKeys.stats(), queryFn: () => api<AdminStats>("/admin/stats") });

export const useAdminReports = (query: Query) =>
  useAdminList<AdminReport>("reports", "/admin/reports", query);
export const useAdminListings = (query: Query) =>
  useAdminList<AdminListing>("listings", "/admin/listings", query);
export const useAdminUsers = (query: Query) =>
  useAdminList<AdminUser>("users", "/admin/users", query);
export const useAuditLogs = (query: Query) =>
  useAdminList<AuditEntry>("audit", "/admin/audit-logs", query);

export const useAdminCategories = () =>
  useQuery({
    queryKey: adminKeys.list("categories", {}),
    queryFn: () => api<AdminCategory[]>("/admin/categories"),
  });

/** Mutación genérica del panel: invalida todo lo del admin y lo público afectado. */
export function useAdminAction<TVars>(request: (vars: TVars) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.all });
      void qc.invalidateQueries({ queryKey: browseKeys.all });
      void qc.invalidateQueries({ queryKey: catalogKeys.categories });
    },
  });
}

export const adminApi = {
  resolveReport: (v: {
    id: number;
    status: "resolved" | "dismissed";
    action: string;
    note?: string;
  }) =>
    api(`/admin/reports/${v.id}`, {
      method: "PATCH",
      body: { status: v.status, action: v.action, resolution_note: v.note || null },
    }),
  hideListing: (v: { id: number; reason: string }) =>
    api(`/admin/listings/${v.id}/hide`, { method: "POST", body: { reason: v.reason } }),
  restoreListing: (v: { id: number }) => api(`/admin/listings/${v.id}/restore`, { method: "POST" }),
  suspendUser: (v: { id: number; reason: string }) =>
    api(`/admin/users/${v.id}/suspend`, { method: "POST", body: { reason: v.reason } }),
  reactivateUser: (v: { id: number }) => api(`/admin/users/${v.id}/reactivate`, { method: "POST" }),
  setRole: (v: { id: number; role: "user" | "admin" }) =>
    api(`/admin/users/${v.id}/role`, { method: "PATCH", body: { role: v.role } }),
  saveCategory: (v: { id?: number; body: Record<string, unknown> }) =>
    v.id
      ? api<AdminCategory>(`/admin/categories/${v.id}`, { method: "PATCH", body: v.body })
      : api<AdminCategory>("/admin/categories", { method: "POST", body: v.body }),
};
