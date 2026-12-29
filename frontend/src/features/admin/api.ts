import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { catalogKeys } from "@/features/catalog/api";
import { marketingKeys } from "@/features/marketing/api";
import { chatKeys } from "@/features/chat/api";
import { notificationKeys } from "@/features/notifications/api";
import { productKeys } from "@/features/products/api";
import { shopKeys } from "@/features/shop/api";
import { api } from "@/lib/api";
import type {
  AdminBanner,
  AdminCategory,
  AdminCustomer,
  AdminOrderRow,
  AdminPage,
  AdminProduct,
  AdminProductPage,
  AdminReview,
  AdminStats,
  AuditEntry,
  ConversationPage,
  ConversationSummary,
  OrderDetail,
  ProductImage,
  ProductUpdate,
  ShippingRate,
  Subscriber,
} from "@/types";

type Query = Record<string, string | number | boolean | undefined | null>;

export interface BannerBody {
  title: string;
  subtitle: string | null;
  cta_label: string | null;
  link_url: string | null;
  show_text: boolean;
  sort_order: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

export const adminKeys = {
  all: ["admin"] as const,
  stats: () => [...adminKeys.all, "stats"] as const,
  list: (kind: string, query: Query) => [...adminKeys.all, kind, query] as const,
  product: (id: number) => [...adminKeys.all, "product", id] as const,
  order: (code: string) => [...adminKeys.all, "order", code] as const,
  conversation: (id: number) => [...adminKeys.all, "conversation", id] as const,
};

function useAdminList<T>(kind: string, path: string, query: Query) {
  return useQuery({
    queryKey: adminKeys.list(kind, query),
    queryFn: () => api<AdminPage<T>>(path, { query }),
    placeholderData: keepPreviousData,
  });
}

export const useAdminStats = () =>
  useQuery({
    queryKey: adminKeys.stats(),
    queryFn: () => api<AdminStats>("/admin/stats"),
    refetchInterval: 60_000,
  });

export const useAdminOrders = (query: Query) =>
  useAdminList<AdminOrderRow>("orders", "/admin/orders", query);
export const useAdminCustomers = (query: Query) =>
  useAdminList<AdminCustomer>("customers", "/admin/customers", query);
export const useAdminReviews = (query: Query) =>
  useAdminList<AdminReview>("reviews", "/admin/reviews", query);
export const useAuditLogs = (query: Query) =>
  useAdminList<AuditEntry>("audit", "/admin/audit-logs", query);

export const useAdminProducts = (query: Query) =>
  useQuery({
    queryKey: adminKeys.list("products", query),
    queryFn: () => api<AdminProductPage>("/admin/products", { query }),
    placeholderData: keepPreviousData,
  });

export const useAdminProduct = (id: number | null) =>
  useQuery({
    queryKey: adminKeys.product(id ?? 0),
    queryFn: () => api<AdminProduct>(`/admin/products/${id}`),
    enabled: id !== null,
  });

export const useAdminOrder = (code: string | undefined) =>
  useQuery({
    queryKey: adminKeys.order(code ?? ""),
    queryFn: () => api<OrderDetail>(`/admin/orders/${code}`),
    enabled: Boolean(code),
  });

export const useCustomerOrders = (userId: number | null) =>
  useQuery({
    queryKey: adminKeys.list("customer-orders", { userId }),
    queryFn: () => api<AdminOrderRow[]>(`/admin/customers/${userId}/orders`),
    enabled: userId !== null,
  });

export const useShippingRates = () =>
  useQuery({
    queryKey: adminKeys.list("shipping", {}),
    queryFn: () => api<ShippingRate[]>("/admin/shipping-rates"),
  });

export const useAdminInbox = (query: Query) =>
  useQuery({
    queryKey: [...chatKeys.all, "staff", "list", query],
    queryFn: () => api<ConversationPage>("/admin/conversations", { query }),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });

export const useAdminConversation = (id: number | null) =>
  useQuery({
    queryKey: chatKeys.detail("staff", id ?? 0),
    queryFn: () => api<ConversationSummary>(`/admin/conversations/${id}`),
    enabled: id !== null,
  });

export const useAdminBanners = () =>
  useQuery({
    queryKey: adminKeys.list("banners", {}),
    queryFn: () => api<AdminBanner[]>("/admin/banners"),
  });

export const useSubscribers = (query: Query) =>
  useAdminList<Subscriber>("newsletter", "/admin/newsletter", query);

export const useAdminCategories = () =>
  useQuery({
    queryKey: adminKeys.list("categories", {}),
    queryFn: () => api<AdminCategory[]>("/admin/categories"),
  });

/** Mutación genérica del panel: invalida lo del panel y lo público que pudo cambiar. */
export function useAdminAction<TVars, TResult = unknown>(
  request: (vars: TVars) => Promise<TResult>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.all });
      void qc.invalidateQueries({ queryKey: productKeys.all });
      void qc.invalidateQueries({ queryKey: catalogKeys.categories });
      void qc.invalidateQueries({ queryKey: shopKeys.cities });
      void qc.invalidateQueries({ queryKey: chatKeys.all });
      void qc.invalidateQueries({ queryKey: notificationKeys.counters });
      void qc.invalidateQueries({ queryKey: marketingKeys.banners });
    },
  });
}

export const adminApi = {
  // Productos
  createProduct: (v: { category_id: number; title?: string }) =>
    api<AdminProduct>("/admin/products", { method: "POST", body: v }),
  updateProduct: (v: { id: number; body: ProductUpdate }) =>
    api<AdminProduct>(`/admin/products/${v.id}`, { method: "PATCH", body: v.body }),
  setStock: (v: { id: number; stock: number }) =>
    api<AdminProduct>(`/admin/products/${v.id}/stock`, { method: "PUT", body: { stock: v.stock } }),
  publishProduct: (v: { id: number }) =>
    api<AdminProduct>(`/admin/products/${v.id}/publish`, { method: "POST" }),
  archiveProduct: (v: { id: number }) =>
    api<AdminProduct>(`/admin/products/${v.id}/archive`, { method: "POST" }),
  uploadImage: (v: { id: number; file: Blob; name: string }) => {
    const formData = new FormData();
    formData.append("file", v.file, v.name);
    return api<ProductImage>(`/admin/products/${v.id}/images`, { method: "POST", formData });
  },
  deleteImage: (v: { id: number; imageId: number }) =>
    api<void>(`/admin/products/${v.id}/images/${v.imageId}`, { method: "DELETE" }),
  reorderImages: (v: { id: number; imageIds: number[] }) =>
    api<ProductImage[]>(`/admin/products/${v.id}/images/order`, {
      method: "PUT",
      body: { image_ids: v.imageIds },
    }),
  // Pedidos
  prepareOrder: (v: { code: string }) =>
    api<OrderDetail>(`/admin/orders/${v.code}/prepare`, { method: "POST" }),
  shipOrder: (v: {
    code: string;
    carrier?: string | null;
    tracking_number?: string | null;
    tracking_url?: string | null;
  }) =>
    api<OrderDetail>(`/admin/orders/${v.code}/ship`, {
      method: "POST",
      body: {
        carrier: v.carrier || null,
        tracking_number: v.tracking_number || null,
        tracking_url: v.tracking_url || null,
      },
    }),
  deliverOrder: (v: { code: string }) =>
    api<OrderDetail>(`/admin/orders/${v.code}/deliver`, { method: "POST" }),
  cancelOrder: (v: { code: string; reason: string }) =>
    api<OrderDetail>(`/admin/orders/${v.code}/cancel`, {
      method: "POST",
      body: { reason: v.reason },
    }),
  addNote: (v: { code: string; note: string }) =>
    api<OrderDetail>(`/admin/orders/${v.code}/notes`, { method: "POST", body: { note: v.note } }),
  resolveReview: (v: { code: string; note: string }) =>
    api<OrderDetail>(`/admin/orders/${v.code}/resolve-review`, {
      method: "POST",
      body: { note: v.note },
    }),
  // Clientes
  suspendUser: (v: { id: number; reason: string }) =>
    api(`/admin/customers/${v.id}/suspend`, { method: "POST", body: { reason: v.reason } }),
  reactivateUser: (v: { id: number }) =>
    api(`/admin/customers/${v.id}/reactivate`, { method: "POST" }),
  setRole: (v: { id: number; role: "user" | "admin" }) =>
    api(`/admin/customers/${v.id}/role`, { method: "PATCH", body: { role: v.role } }),
  // Envíos
  saveRate: (v: {
    city_id: number;
    price: number;
    days_min: number;
    days_max: number;
    is_active: boolean;
  }) => api<ShippingRate>("/admin/shipping-rates", { method: "PUT", body: v }),
  deleteRate: (v: { id: number }) =>
    api<void>(`/admin/shipping-rates/${v.id}`, { method: "DELETE" }),
  // Reseñas
  hideReview: (v: { id: number }) => api(`/admin/reviews/${v.id}/hide`, { method: "POST" }),
  restoreReview: (v: { id: number }) => api(`/admin/reviews/${v.id}/restore`, { method: "POST" }),
  // Mensajes
  setConversationStatus: (v: { id: number; value: "open" | "closed" }) =>
    api<ConversationSummary>(`/admin/conversations/${v.id}/status`, {
      method: "POST",
      query: { value: v.value },
    }),
  // Banners
  saveBanner: (v: { id?: number; body: BannerBody }) =>
    v.id
      ? api<AdminBanner>(`/admin/banners/${v.id}`, { method: "PUT", body: v.body })
      : api<AdminBanner>("/admin/banners", { method: "POST", body: v.body }),
  uploadBannerImage: (v: { id: number; file: Blob; name: string }) => {
    const formData = new FormData();
    formData.append("file", v.file, v.name);
    return api<AdminBanner>(`/admin/banners/${v.id}/image`, { method: "POST", formData });
  },
  deleteBanner: (v: { id: number }) => api<void>(`/admin/banners/${v.id}`, { method: "DELETE" }),
  // Boletín
  deleteSubscriber: (v: { id: number }) =>
    api<void>(`/admin/newsletter/${v.id}`, { method: "DELETE" }),
  // Categorías
  saveCategory: (v: { id?: number; body: Record<string, unknown> }) =>
    v.id
      ? api<AdminCategory>(`/admin/categories/${v.id}`, { method: "PATCH", body: v.body })
      : api<AdminCategory>("/admin/categories", { method: "POST", body: v.body }),
};
