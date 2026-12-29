import { createLocalStore } from "@/lib/local-store";

export const MAX_COMPARE = 4;

const store = createLocalStore<number[]>("eco-compare-v1", [], (raw) =>
  Array.isArray(raw)
    ? raw
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0)
        .slice(0, MAX_COMPARE)
    : [],
);

export const compareList = {
  toggle(id: number): "added" | "removed" | "full" {
    const current = store.get();
    if (current.includes(id)) {
      store.set(current.filter((x) => x !== id));
      return "removed";
    }
    if (current.length >= MAX_COMPARE) return "full";
    store.set([...current, id]);
    return "added";
  },
  remove(id: number) {
    store.set((ids) => ids.filter((x) => x !== id));
  },
  clear() {
    store.set([]);
  },
};

export function useCompareIds(): number[] {
  return store.useValue();
}
