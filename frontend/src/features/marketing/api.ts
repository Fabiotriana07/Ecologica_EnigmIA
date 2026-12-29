import { useMutation, useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import type { Banner } from "@/types";

export const marketingKeys = {
  banners: ["banners"] as const,
};

export function useBanners() {
  return useQuery({
    queryKey: marketingKeys.banners,
    queryFn: () => api<Banner[]>("/banners"),
    staleTime: 5 * 60_000,
  });
}

export function useSubscribe() {
  return useMutation({
    mutationFn: (email: string) =>
      api<{ message: string }>("/newsletter", {
        method: "POST",
        body: { email, consent: true, source: "footer" },
      }),
  });
}
