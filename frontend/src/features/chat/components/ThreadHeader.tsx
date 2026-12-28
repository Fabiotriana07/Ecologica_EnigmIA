import { ArrowLeft, Bookmark, BookmarkX, Flag, HandCoins, MoreVertical } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useReservation } from "@/features/chat/api";
import { OfferDialog } from "@/features/chat/components/ChatDialogs";
import { StatusBadge } from "@/features/listings/components/badges";
import { ListingPhoto } from "@/features/listings/components/ListingPhoto";
import { ReportDialog } from "@/features/reports/ReportDialog";
import { errorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { listingPath, profilePath } from "@/lib/paths";
import type { ConversationDetail } from "@/types";

export function ThreadHeader({
  conversation,
  onChanged,
  extraActions,
}: {
  conversation: ConversationDetail;
  onChanged: () => void;
  extraActions?: React.ReactNode;
}) {
  const reservation = useReservation();
  const { listing, permissions, other_party: other } = conversation;
  const perms = permissions;
  const isSeller = conversation.role === "seller";
  const hasSellerActions =
    isSeller && Boolean(perms.can_reserve || perms.can_unreserve || extraActions);
  const [reporting, setReporting] = useState(false);

  async function reserve(action: "reserve" | "unreserve") {
    try {
      await reservation.mutateAsync({
        listingId: listing.id,
        action,
        buyerId: other.id,
        conversationId: conversation.id,
      });
      toast.success(
        action === "reserve" ? `Reservado para ${other.display_name}` : "Quitaste la reserva",
      );
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="border-b bg-card">
      <div className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Volver a la bandeja"
        >
          <Link to="/mensajes">
            <ArrowLeft />
          </Link>
        </Button>
        <Link
          to={listingPath(listing)}
          className="w-14 shrink-0 overflow-hidden rounded-md"
          tabIndex={-1}
          aria-hidden="true"
        >
          <ListingPhoto cover={listing.cover} alt="" sizes="56px" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link
            to={listingPath(listing)}
            className="block truncate text-sm font-semibold hover:underline"
          >
            {listing.title}
          </Link>
          <div className="flex items-center gap-2 text-sm">
            <span className="font-bold tabular">
              {listing.price ? formatPrice(listing.price) : ""}
            </span>
            {listing.status !== "active" ? (
              <StatusBadge status={listing.status} className="py-0.5" />
            ) : null}
          </div>
          <Link
            to={profilePath(other.id)}
            className="block truncate text-xs text-muted-foreground hover:underline"
          >
            {conversation.role === "seller" ? "Interesado:" : "Vendedor:"} {other.display_name}
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {perms.can_offer && listing.price && conversation.min_offer ? (
            <OfferDialog
              listingId={listing.id}
              price={listing.price}
              minOffer={conversation.min_offer}
              onDone={onChanged}
              trigger={
                <Button size="sm" variant="outline">
                  <HandCoins aria-hidden="true" />
                  <span className="hidden sm:inline">Hacer oferta</span>
                </Button>
              }
            />
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon-sm" variant="ghost" aria-label="Más acciones">
                <MoreVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              {isSeller && perms.can_reserve ? (
                <DropdownMenuItem onSelect={() => void reserve("reserve")}>
                  <Bookmark aria-hidden="true" /> Reservar para {other.display_name}
                </DropdownMenuItem>
              ) : null}
              {isSeller && perms.can_unreserve ? (
                <DropdownMenuItem onSelect={() => void reserve("unreserve")}>
                  <BookmarkX aria-hidden="true" /> Quitar la reserva
                </DropdownMenuItem>
              ) : null}
              {isSeller ? extraActions : null}
              {hasSellerActions ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem onSelect={() => setReporting(true)}>
                <Flag aria-hidden="true" /> Reportar a {other.display_name}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {reporting ? (
        <ReportDialog
          open={reporting}
          onOpenChange={setReporting}
          targetType="user"
          targetId={other.id}
          targetLabel={<strong className="text-foreground">{other.display_name}</strong>}
        />
      ) : null}
    </div>
  );
}
