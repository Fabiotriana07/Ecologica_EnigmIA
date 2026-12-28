import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, uploadWithProgress } from "@/lib/api";
import type { ListingStatus } from "@/lib/constants";
import type { ListingImage, ListingUpdate, MyListingsOut, OwnerListing } from "@/types";

export const listingKeys = {
  all: ["listings"] as const,
  mine: () => [...listingKeys.all, "mine"] as const,
  mineList: (status: string | null, page: number) =>
    [...listingKeys.mine(), "list", status ?? "all", page] as const,
  mineDetail: (id: number) => [...listingKeys.mine(), "detail", id] as const,
};

export function useMyListings(status: ListingStatus | null, page: number) {
  return useQuery({
    queryKey: listingKeys.mineList(status, page),
    queryFn: () => api<MyListingsOut>("/me/listings", { query: { status, page, page_size: 20 } }),
    placeholderData: keepPreviousData,
  });
}

export function useMyListing(id: number | null) {
  return useQuery({
    queryKey: listingKeys.mineDetail(id ?? 0),
    queryFn: () => api<OwnerListing>(`/me/listings/${id}`),
    enabled: id !== null,
    staleTime: 0,
  });
}

function useSetOwnerListing() {
  const qc = useQueryClient();
  return (listing: OwnerListing) => {
    qc.setQueryData(listingKeys.mineDetail(listing.id), listing);
    void qc.invalidateQueries({ queryKey: [...listingKeys.mine(), "list"] });
    void qc.invalidateQueries({ queryKey: ["public-listings"] });
  };
}

export function useCreateListing() {
  const setListing = useSetOwnerListing();
  return useMutation({
    mutationFn: (body: { category_id: number; title?: string }) =>
      api<OwnerListing>("/listings", { method: "POST", body }),
    onSuccess: setListing,
  });
}

export function useUpdateListing(id: number) {
  const setListing = useSetOwnerListing();
  return useMutation({
    mutationFn: (body: ListingUpdate) =>
      api<OwnerListing>(`/listings/${id}`, { method: "PATCH", body }),
    onSuccess: setListing,
  });
}

export type ListingAction = "publish" | "pause" | "resume" | "renew";

export function useListingAction() {
  const setListing = useSetOwnerListing();
  return useMutation({
    mutationFn: ({ id, action }: { id: number; action: ListingAction }) =>
      api<OwnerListing>(`/listings/${id}/${action}`, { method: "POST" }),
    onSuccess: setListing,
  });
}

export function useDeleteListing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/listings/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: listingKeys.mine() });
      void qc.invalidateQueries({ queryKey: ["public-listings"] });
    },
  });
}

export function uploadListingImage(
  listingId: number,
  file: Blob,
  filename: string,
  onProgress?: (fraction: number) => void,
) {
  const form = new FormData();
  form.append("file", file, filename);
  return uploadWithProgress<ListingImage>(`/listings/${listingId}/images`, form, onProgress);
}

export function deleteListingImage(listingId: number, imageId: number) {
  return api<void>(`/listings/${listingId}/images/${imageId}`, { method: "DELETE" });
}

export function reorderListingImages(listingId: number, imageIds: number[]) {
  return api<ListingImage[]>(`/listings/${listingId}/images/order`, {
    method: "PUT",
    body: { image_ids: imageIds },
  });
}
