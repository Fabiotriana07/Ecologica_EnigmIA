import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/auth-context";
import { browseKeys } from "@/features/browse/api";
import { api } from "@/lib/api";
import type { ListingPage, PublicProfile, ReviewPage } from "@/types";

export function useProfile(id: number | null) {
  return useQuery({
    queryKey: ["profile", id],
    queryFn: () => api<PublicProfile>(`/users/${id}`),
    enabled: id !== null,
  });
}

export function useProfileListings(id: number | null, page: number) {
  const { user, status } = useAuth();
  return useQuery({
    // Bajo browseKeys.all para que el corazón actualice esta lista también.
    queryKey: [...browseKeys.all, "profile", id, page, user?.id ?? null],
    queryFn: () => api<ListingPage>(`/users/${id}/listings`, { query: { page, page_size: 12 } }),
    enabled: id !== null && status !== "loading",
    placeholderData: keepPreviousData,
  });
}

export function useProfileReviews(id: number | null, page: number) {
  return useQuery({
    queryKey: ["profile-reviews", id, page],
    queryFn: () => api<ReviewPage>(`/users/${id}/reviews`, { query: { page, page_size: 10 } }),
    enabled: id !== null,
    placeholderData: keepPreviousData,
  });
}
