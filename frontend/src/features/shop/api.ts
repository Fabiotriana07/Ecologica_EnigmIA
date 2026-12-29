import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/auth-context";
import type { CartLine } from "@/features/cart/cart";
import { api } from "@/lib/api";
import type {
  Address,
  AddressIn,
  CheckoutAction,
  MyReview,
  OrderCreated,
  OrderDetail,
  OrderPage,
  Quote,
  ShippingCity,
  TrackResult,
} from "@/types";

export const shopKeys = {
  cities: ["shipping-cities"] as const,
  quote: (lines: CartLine[], cityId: number | null) => ["quote", lines, cityId] as const,
  addresses: ["addresses"] as const,
  orders: ["orders"] as const,
  ordersPage: (page: number) => ["orders", "page", page] as const,
  order: (code: string) => ["orders", "detail", code] as const,
};

export function useShippingCities() {
  return useQuery({
    queryKey: shopKeys.cities,
    queryFn: () => api<ShippingCity[]>("/shipping/cities"),
    staleTime: 10 * 60_000,
  });
}

export function useQuote(lines: CartLine[], cityId: number | null) {
  return useQuery({
    queryKey: shopKeys.quote(lines, cityId),
    queryFn: () =>
      api<Quote>("/checkout/quote", { method: "POST", body: { items: lines, city_id: cityId } }),
    enabled: lines.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

// --- Direcciones -------------------------------------------------------------------------------

export function useAddresses() {
  const { status } = useAuth();
  return useQuery({
    queryKey: shopKeys.addresses,
    queryFn: () => api<Address[]>("/me/addresses"),
    enabled: status === "authenticated",
  });
}

export function useSaveAddress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: AddressIn }) =>
      api<Address>(id ? `/me/addresses/${id}` : "/me/addresses", {
        method: id ? "PUT" : "POST",
        body: data,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: shopKeys.addresses }),
  });
}

export function useDeleteAddress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/me/addresses/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: shopKeys.addresses }),
  });
}

// --- Pedidos -----------------------------------------------------------------------------------

export function useMyOrders(page: number) {
  const { status } = useAuth();
  return useQuery({
    queryKey: shopKeys.ordersPage(page),
    queryFn: () => api<OrderPage>("/orders", { query: { page, page_size: 10 } }),
    enabled: status === "authenticated",
    placeholderData: keepPreviousData,
  });
}

export function useOrder(
  code: string | undefined,
  opts: { poll?: (order: OrderDetail | undefined) => number | false } = {},
) {
  const { status } = useAuth();
  const { poll } = opts;
  return useQuery({
    queryKey: shopKeys.order(code ?? ""),
    queryFn: () => api<OrderDetail>(`/orders/${code}`),
    enabled: status === "authenticated" && Boolean(code),
    refetchInterval: poll ? (query) => poll(query.state.data) : undefined,
  });
}

export function useCreateOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { items: CartLine[]; address_id: number; customer_note?: string | null }) =>
      api<OrderCreated>("/orders", { method: "POST", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: shopKeys.orders }),
  });
}

export function usePayOrder() {
  return useMutation({
    mutationFn: (code: string) => api<CheckoutAction>(`/orders/${code}/pay`, { method: "POST" }),
  });
}

export function useCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => api<OrderDetail>(`/orders/${code}/cancel`, { method: "POST" }),
    onSuccess: (order) => {
      qc.setQueryData(shopKeys.order(order.code), order);
      void qc.invalidateQueries({ queryKey: shopKeys.orders });
    },
  });
}

export function syncPayment(code: string, transactionId: string) {
  return api<OrderDetail>(`/orders/${code}/payments/sync`, {
    method: "POST",
    body: { transaction_id: transactionId },
  });
}

export function useReviewItem(code: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      rating,
      comment,
    }: {
      itemId: number;
      rating: number;
      comment?: string;
    }) =>
      api<MyReview>(`/orders/${code}/items/${itemId}/review`, {
        method: "POST",
        body: { rating, comment: comment || null },
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: shopKeys.order(code) }),
  });
}

export function trackOrder(code: string, email: string) {
  return api<TrackResult>("/orders/track", { method: "POST", body: { code, email } });
}

/** Lleva al cliente a la pasarela (formulario GET con los parámetros firmados por el backend). */
export function goToCheckout(action: CheckoutAction) {
  const url = new URL(action.url, window.location.origin);
  for (const [key, value] of Object.entries(action.params)) url.searchParams.set(key, value);
  window.location.assign(url.toString());
}
