import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import type { AttributeSchema, Category, City } from "@/types";

export const catalogKeys = {
  categories: ["categories"] as const,
  cities: (q: string) => ["cities", q] as const,
};

export function useCategories() {
  return useQuery({
    queryKey: catalogKeys.categories,
    queryFn: () => api<Category[]>("/categories"),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

/** Busca una categoría (grupo u hoja) por id o slug dentro del árbol. */
export function findCategory(
  tree: Category[] | undefined,
  match: { id?: number | null; slug?: string | null },
): { category: Category; parent: Category | null } | null {
  if (!tree) return null;
  for (const group of tree) {
    if (group.id === match.id || group.slug === match.slug)
      return { category: group, parent: null };
    for (const child of group.children ?? []) {
      if (child.id === match.id || child.slug === match.slug)
        return { category: child, parent: group };
    }
  }
  return null;
}

export function schemaOf(category: Category | null | undefined): AttributeSchema {
  const raw = category?.attribute_schema as unknown as AttributeSchema | undefined;
  return { fields: raw?.fields ?? [] };
}

export function useCitySearch(q: string, enabled = true) {
  return useQuery({
    queryKey: catalogKeys.cities(q.trim().toLowerCase()),
    queryFn: () => api<City[]>("/locations/cities", { query: { q } }),
    enabled,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
}
