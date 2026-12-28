import { ShoppingBag, Star, Store } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { ListingPhoto } from "@/features/listings/components/ListingPhoto";
import { RatingStars } from "@/features/listings/components/SellerCard";
import { useMySales } from "@/features/sales/api";
import { ReviewDialog } from "@/features/sales/ReviewDialog";
import { formatDate, formatPrice, formatRelative } from "@/lib/format";
import { listingPath, profilePath } from "@/lib/paths";
import type { Sale } from "@/types";

function SaleRow({ sale, onReview }: { sale: Sale; onReview: (s: Sale) => void }) {
  return (
    <li className="flex gap-4 rounded-lg border bg-card p-4">
      <Link
        to={listingPath(sale.listing)}
        className="w-24 shrink-0 overflow-hidden rounded-md"
        tabIndex={-1}
        aria-hidden="true"
      >
        <ListingPhoto cover={sale.listing.cover} alt="" sizes="96px" />
      </Link>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <Link to={listingPath(sale.listing)} className="truncate font-medium hover:underline">
            {sale.listing.title}
          </Link>
          <span className="font-bold tabular">{formatPrice(sale.final_price)}</span>
        </div>
        <p className="text-sm text-muted-foreground">
          {formatDate(sale.created_at)}
          {sale.other_party ? (
            <>
              {" · "}
              {sale.role === "seller" ? "Comprador: " : "Vendedor: "}
              <Link
                to={profilePath(sale.other_party.id)}
                className="font-medium text-foreground hover:underline"
              >
                {sale.other_party.display_name}
              </Link>
            </>
          ) : (
            " · Venta por fuera de Ecológica"
          )}
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {sale.review_status === "pending" ? (
            <>
              <Button size="sm" onClick={() => onReview(sale)}>
                <Star aria-hidden="true" /> Calificar
              </Button>
              {sale.review_deadline ? (
                <span className="text-xs text-muted-foreground">
                  Puedes calificar hasta {formatDate(sale.review_deadline, { year: undefined })}
                </span>
              ) : null}
            </>
          ) : sale.review_status === "done" && sale.my_review ? (
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              Tu calificación: <RatingStars value={sale.my_review.rating} />
            </span>
          ) : sale.review_status === "expired" ? (
            <span className="text-xs text-muted-foreground">El plazo para calificar terminó.</span>
          ) : null}
          {sale.their_review ? (
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <UserAvatar
                name={sale.other_party?.display_name ?? "?"}
                src={sale.other_party?.avatar_url}
                className="size-5 text-[9px]"
              />
              Te calificó <RatingStars value={sale.their_review.rating} />
              <span className="text-xs">{formatRelative(sale.their_review.created_at)}</span>
            </span>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function SalesList({ role }: { role: "seller" | "buyer" }) {
  const [page, setPage] = useState(1);
  const [reviewing, setReviewing] = useState<Sale | null>(null);
  const query = useMySales(role, page);

  if (query.isPending) {
    return (
      <div className="flex justify-center py-16 text-primary">
        <Spinner className="[&_svg]:size-7" />
      </div>
    );
  }
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  if (!query.data.items.length) {
    return role === "seller" ? (
      <EmptyState
        icon={Store}
        title="Aún no has vendido nada"
        description="Cuando marques una publicación como vendida, aparecerá aquí para que califiques a quien te compró."
        action={
          <Button asChild>
            <Link to="/mis-publicaciones">Ir a mis publicaciones</Link>
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={ShoppingBag}
        title="Aún no tienes compras"
        description="Cuando un vendedor registre una venta a tu nombre, la verás aquí para calificarlo."
        action={
          <Button asChild>
            <Link to="/explorar">Explorar publicaciones</Link>
          </Button>
        }
      />
    );
  }
  return (
    <>
      <ul className="space-y-3">
        {query.data.items.map((s) => (
          <SaleRow key={s.id} sale={s} onReview={setReviewing} />
        ))}
      </ul>
      <Pagination
        className="mt-6"
        page={query.data.page}
        pages={query.data.pages}
        onChange={setPage}
      />
      {reviewing ? (
        <ReviewDialog
          open
          onOpenChange={(o) => !o && setReviewing(null)}
          saleId={reviewing.id}
          otherName={reviewing.other_party?.display_name ?? ""}
          listingTitle={reviewing.listing.title ?? ""}
        />
      ) : null}
    </>
  );
}
