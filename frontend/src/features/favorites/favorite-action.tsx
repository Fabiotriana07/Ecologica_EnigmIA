import { FavoriteButton } from "@/features/favorites/FavoriteButton";
import type { ListingCardData } from "@/types";

/** Para usar como renderAction de ListingGrid. */
export function renderFavorite(item: ListingCardData) {
  return <FavoriteButton listingId={item.id} isFavorite={Boolean(item.is_favorite)} />;
}
