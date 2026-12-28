export function listingPath(listing: { id: number; slug: string }) {
  return `/p/${listing.id}/${listing.slug}`;
}

export function editListingPath(id: number, step?: number) {
  return step ? `/vender/${id}?paso=${step}` : `/vender/${id}`;
}

export function profilePath(userId: number) {
  return `/u/${userId}`;
}
