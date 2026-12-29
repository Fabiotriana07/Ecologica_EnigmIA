import { MAX_QUANTITY_PER_ITEM } from "@/lib/constants";
import { createLocalStore } from "@/lib/local-store";

export interface CartLine {
  product_id: number;
  quantity: number;
}

const MAX_LINES = 20;

function parseLines(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];
  const out: CartLine[] = [];
  for (const item of raw) {
    const id = Number((item as CartLine)?.product_id);
    const qty = Number((item as CartLine)?.quantity);
    if (Number.isInteger(id) && id > 0 && Number.isInteger(qty) && qty > 0) {
      out.push({ product_id: id, quantity: Math.min(qty, MAX_QUANTITY_PER_ITEM) });
    }
  }
  return out.slice(0, MAX_LINES);
}

const store = createLocalStore<CartLine[]>("eco-cart-v1", [], parseLines);

function clamp(quantity: number, max = MAX_QUANTITY_PER_ITEM) {
  return Math.max(1, Math.min(Math.floor(quantity), max));
}

export const cart = {
  add(productId: number, quantity = 1, max = MAX_QUANTITY_PER_ITEM) {
    store.set((lines) => {
      const existing = lines.find((l) => l.product_id === productId);
      if (existing) {
        return lines.map((l) =>
          l.product_id === productId ? { ...l, quantity: clamp(l.quantity + quantity, max) } : l,
        );
      }
      return [...lines, { product_id: productId, quantity: clamp(quantity, max) }].slice(
        -MAX_LINES,
      );
    });
  },
  setQuantity(productId: number, quantity: number, max = MAX_QUANTITY_PER_ITEM) {
    store.set((lines) =>
      lines.map((l) => (l.product_id === productId ? { ...l, quantity: clamp(quantity, max) } : l)),
    );
  },
  remove(productId: number) {
    store.set((lines) => lines.filter((l) => l.product_id !== productId));
  },
  clear() {
    store.set([]);
  },
  lines: () => store.get(),
};

export function useCartLines(): CartLine[] {
  return store.useValue();
}

export function useCartCount(): number {
  return store.useValue().reduce((sum, line) => sum + line.quantity, 0);
}
