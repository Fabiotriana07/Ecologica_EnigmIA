import type { ListingCardData, OwnerListing } from "@/types";

/** Datos de tarjeta a partir de la vista del dueño (para la vista previa). */
export function ownerToCard(listing: OwnerListing): ListingCardData {
  const cover = listing.images[0];
  return {
    id: listing.id,
    slug: listing.slug,
    title: listing.title,
    price: listing.price,
    previous_price: listing.previous_price,
    is_negotiable: listing.is_negotiable,
    condition: listing.condition,
    functional_status: listing.functional_status,
    status: listing.status,
    cover: cover ? { sm: cover.sm, md: cover.md, width: cover.width, height: cover.height } : null,
    images_count: listing.images.length,
    city: listing.city,
    published_at: listing.published_at ?? new Date().toISOString(),
    category: { icon: listing.category.icon },
  };
}
