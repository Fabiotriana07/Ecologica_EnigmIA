import { BadgeCheck, MapPin, Sparkles, Star } from "lucide-react";
import { Link } from "react-router";

import { UserAvatar } from "@/components/common/UserAvatar";
import { formatDate, formatNumber } from "@/lib/format";
import { profilePath } from "@/lib/paths";
import { cn } from "@/lib/utils";
import type { Seller } from "@/types";

export function RatingStars({
  value,
  count,
  size = "sm",
  className,
}: {
  value: number;
  count?: number;
  size?: "sm" | "md";
  className?: string;
}) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span
      className={cn("inline-flex items-center gap-1", className)}
      role="img"
      aria-label={count === 0 ? "Sin reseñas todavía" : `${value.toFixed(1)} de 5 estrellas`}
    >
      <span className="flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={cn(
              size === "sm" ? "size-3.5" : "size-5",
              i <= rounded ? "fill-highlight text-highlight" : "text-border",
            )}
          />
        ))}
      </span>
      {count !== undefined ? (
        <span className="text-xs text-muted-foreground" aria-hidden="true">
          {count ? `${value.toFixed(1)} (${count})` : "Sin reseñas"}
        </span>
      ) : null}
    </span>
  );
}

export function SellerBadges({ badges }: { badges: string[] }) {
  if (!badges.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.includes("trusted") ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">
          <BadgeCheck className="size-3.5" aria-hidden="true" /> Vendedor confiable
        </span>
      ) : null}
      {badges.includes("new") ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-highlight/20 px-2 py-0.5 text-xs font-semibold text-highlight-foreground">
          <Sparkles className="size-3.5" aria-hidden="true" /> Nuevo en Ecológica
        </span>
      ) : null}
    </div>
  );
}

export function SellerCard({ seller, linkable = true }: { seller: Seller; linkable?: boolean }) {
  const name = (
    <span className="block truncate text-[15px] font-semibold">{seller.display_name}</span>
  );
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-center gap-3">
        <UserAvatar
          name={seller.display_name}
          src={seller.avatar_url}
          className="size-12 text-base"
        />
        <div className="min-w-0 flex-1">
          {linkable ? (
            <Link to={profilePath(seller.id)} className="block truncate hover:underline">
              {name}
            </Link>
          ) : (
            name
          )}
          <RatingStars value={seller.rating_avg} count={seller.rating_count} />
        </div>
      </div>
      <SellerBadges badges={seller.badges ?? []} />
      <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
        <div>
          <dt className="text-muted-foreground">En Ecológica desde</dt>
          <dd className="font-medium">{formatDate(seller.member_since, { day: undefined })}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Ventas</dt>
          <dd className="font-medium">{formatNumber(seller.sales_count)}</dd>
        </div>
        {seller.city ? (
          <div className="col-span-2 flex items-center gap-1 text-muted-foreground">
            <MapPin className="size-3.5" aria-hidden="true" />
            {seller.city}
          </div>
        ) : null}
      </dl>
    </div>
  );
}
