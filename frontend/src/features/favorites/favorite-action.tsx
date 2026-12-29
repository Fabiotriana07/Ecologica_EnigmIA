import { FavoriteButton } from "@/features/favorites/FavoriteButton";
import type { ProductCardData } from "@/types";

/** Para usar como renderAction de ProductGrid. */
export function renderFavorite(item: ProductCardData) {
  return <FavoriteButton productId={item.id} isFavorite={Boolean(item.is_favorite)} />;
}
