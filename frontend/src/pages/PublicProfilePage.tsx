import { Leaf, MapPin, MessageSquareQuote, Package, Star } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router";

import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, FullPageSpinner } from "@/components/common/States";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/features/auth/auth-context";
import { renderFavorite } from "@/features/favorites/favorite-action";
import { ListingGrid } from "@/features/listings/components/ListingGrid";
import { RatingStars, SellerBadges } from "@/features/listings/components/SellerCard";
import { useProfile, useProfileListings, useProfileReviews } from "@/features/profile/api";
import { ReportButton } from "@/features/reports/ReportDialog";
import { ApiError } from "@/lib/api";
import { formatDate, formatNumber, formatRelative } from "@/lib/format";
import NotFoundPage from "@/pages/NotFoundPage";

function Stat({ icon: Icon, value, label }: { icon: typeof Star; value: string; label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3">
      <Icon className="size-5 text-primary" aria-hidden="true" />
      <div>
        <p className="text-lg leading-tight font-bold tabular">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

export default function PublicProfilePage() {
  const { id } = useParams();
  const userId = Number(id);
  const valid = Number.isInteger(userId) && userId > 0;
  const [listingsPage, setListingsPage] = useState(1);
  const [reviewsPage, setReviewsPage] = useState(1);
  const profile = useProfile(valid ? userId : null);
  const listings = useProfileListings(valid ? userId : null, listingsPage);
  const reviews = useProfileReviews(valid ? userId : null, reviewsPage);
  const { user } = useAuth();

  if (!valid) return <NotFoundPage />;
  if (profile.isPending) return <FullPageSpinner />;
  if (profile.isError) {
    if (profile.error instanceof ApiError && profile.error.status === 404) return <NotFoundPage />;
    return (
      <div className="container-page py-12">
        <ErrorState onRetry={() => profile.refetch()} />
      </div>
    );
  }
  const p = profile.data;
  const isSelf = user?.id === p.id;

  return (
    <div className="container-page pt-6 pb-12 md:pt-10">
      <title>{`${p.display_name} · Ecológica`}</title>
      <header className="flex flex-col gap-6 rounded-xl border bg-card p-6 shadow-(--shadow-card) md:flex-row md:items-center md:p-8">
        <UserAvatar
          name={p.display_name}
          src={p.avatar_url}
          className="size-20 text-2xl md:size-24"
        />
        <div className="min-w-0 flex-1 space-y-2">
          <h1 className="truncate text-2xl font-bold md:text-3xl">{p.display_name}</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <RatingStars value={p.rating_avg} count={p.rating_count} size="md" />
            {p.city ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-4" aria-hidden="true" /> {p.city}
              </span>
            ) : null}
            <span>En Ecológica desde {formatDate(p.member_since, { day: undefined })}</span>
          </div>
          <SellerBadges badges={p.badges ?? []} />
          {p.bio ? <p className="max-w-2xl text-[15px] text-foreground/90">{p.bio}</p> : null}
        </div>
        <div className="grid grid-cols-3 gap-2 md:w-[26rem] md:shrink-0">
          <Stat
            icon={Package}
            value={formatNumber(p.active_listings)}
            label="Publicaciones activas"
          />
          <Stat icon={Star} value={formatNumber(p.sales_count)} label="Ventas" />
          <Stat icon={Leaf} value={formatNumber(p.items_reused)} label="Aparatos reutilizados" />
        </div>
      </header>
      {isSelf ? null : (
        <div className="mt-2 flex justify-end">
          <ReportButton
            targetType="user"
            targetId={p.id}
            targetLabel={<strong className="text-foreground">{p.display_name}</strong>}
          />
        </div>
      )}

      <Tabs defaultValue="listings" className="mt-8">
        <TabsList>
          <TabsTrigger value="listings">
            Publicaciones ({formatNumber(p.active_listings)})
          </TabsTrigger>
          <TabsTrigger value="reviews">Reseñas ({formatNumber(p.rating_count)})</TabsTrigger>
        </TabsList>
        <TabsContent value="listings" className="mt-5">
          {listings.data && listings.data.items.length === 0 ? (
            <EmptyState icon={Package} title="No tiene publicaciones activas en este momento" />
          ) : (
            <>
              <ListingGrid
                items={listings.data?.items}
                loading={listings.isPending}
                dimmed={listings.isPlaceholderData}
                renderAction={renderFavorite}
              />
              {listings.data ? (
                <Pagination
                  className="mt-8"
                  page={listings.data.page}
                  pages={listings.data.pages}
                  onChange={setListingsPage}
                />
              ) : null}
            </>
          )}
        </TabsContent>
        <TabsContent value="reviews" className="mt-5">
          {reviews.data && reviews.data.items.length === 0 ? (
            <EmptyState
              icon={MessageSquareQuote}
              title="Todavía no tiene reseñas"
              description="Las reseñas solo las pueden dejar personas que compraron o vendieron de verdad."
            />
          ) : (
            <ul className="space-y-3">
              {reviews.data?.items.map((r) => (
                <li key={r.id} className="rounded-lg border bg-card p-4">
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      name={r.reviewer_name}
                      src={r.reviewer_avatar_url}
                      className="size-9"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{r.reviewer_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.reviewee_role === "seller" ? "Le compró" : "Le vendió"}
                        {r.listing_title ? ` «${r.listing_title}»` : ""} ·{" "}
                        {formatRelative(r.created_at)}
                      </p>
                    </div>
                    <RatingStars value={r.rating} />
                  </div>
                  {r.comment ? <p className="mt-3 text-[15px]">{r.comment}</p> : null}
                  {isSelf ? null : (
                    <div className="mt-2 flex justify-end">
                      <ReportButton
                        targetType="review"
                        targetId={r.id}
                        label="Reportar"
                        className="text-xs"
                        targetLabel={<>la reseña de {r.reviewer_name}</>}
                      />
                    </div>
                  )}
                </li>
              ))}
              {reviews.data ? (
                <Pagination
                  className="mt-6"
                  page={reviews.data.page}
                  pages={reviews.data.pages}
                  onChange={setReviewsPage}
                />
              ) : null}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
