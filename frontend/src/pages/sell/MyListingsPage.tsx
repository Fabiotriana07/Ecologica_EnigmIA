import {
  Clock,
  Eye,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Package,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Store,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";

import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, PageHeader } from "@/components/common/States";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useDeleteListing,
  useListingAction,
  useMyListings,
  type ListingAction,
} from "@/features/listings/api";
import { StatusBadge } from "@/features/listings/components/badges";
import { ListingPhoto } from "@/features/listings/components/ListingPhoto";
import { MarkSoldDialog } from "@/features/sales/MarkSoldDialog";
import { errorMessage } from "@/lib/api";
import { type ListingStatus } from "@/lib/constants";
import { formatNumber, formatPrice, formatRelative } from "@/lib/format";
import { editListingPath, listingPath } from "@/lib/paths";
import { cn } from "@/lib/utils";
import type { MyListingItem } from "@/types";

const TABS: { status: ListingStatus | null; label: string }[] = [
  { status: null, label: "Todas" },
  { status: "active", label: "Activas" },
  { status: "draft", label: "Borradores" },
  { status: "reserved", label: "Reservadas" },
  { status: "paused", label: "Pausadas" },
  { status: "expired", label: "Vencidas" },
  { status: "sold", label: "Vendidas" },
  { status: "hidden", label: "Ocultas" },
];

const EDITABLE = new Set(["draft", "active", "paused", "expired"]);
const SELLABLE = new Set(["active", "reserved", "paused"]);
const PUBLIC = new Set(["active", "reserved", "sold"]);

function daysLeft(expiresAt: string | null | undefined): number | null {
  if (!expiresAt) return null;
  return Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000);
}

function Row({
  item,
  onAction,
  onDelete,
  onSell,
  busy,
}: {
  item: MyListingItem;
  onAction: (action: ListingAction) => void;
  onDelete: () => void;
  onSell: () => void;
  busy: boolean;
}) {
  const left = item.status === "active" ? daysLeft(item.expires_at) : null;
  const editable = EDITABLE.has(item.status);
  const primary =
    item.status === "draft"
      ? { label: "Continuar", icon: Pencil, to: editListingPath(item.id) }
      : editable
        ? { label: "Editar", icon: Pencil, to: editListingPath(item.id, 2) }
        : null;

  return (
    <li className="flex gap-3 rounded-lg border bg-card p-3 shadow-(--shadow-card) sm:gap-4 sm:p-4">
      <Link
        to={PUBLIC.has(item.status) ? listingPath(item) : editListingPath(item.id)}
        className="w-24 shrink-0 overflow-hidden rounded-md sm:w-32"
        tabIndex={-1}
        aria-hidden="true"
      >
        <ListingPhoto cover={item.cover} alt="" icon={item.category.icon} sizes="128px" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              to={PUBLIC.has(item.status) ? listingPath(item) : editListingPath(item.id)}
              className="line-clamp-2 font-medium break-words hover:underline"
            >
              {item.title || "Borrador sin título"}
            </Link>
            <p className="mt-0.5 text-[15px] font-bold tabular">
              {item.price ? (
                formatPrice(item.price)
              ) : (
                <span className="font-normal text-muted-foreground">Sin precio</span>
              )}
            </p>
          </div>
          <StatusBadge status={item.status} className="shrink-0" />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
          <span className="inline-flex items-center gap-1" title="Vistas">
            <Eye className="size-3.5" aria-hidden="true" />
            {formatNumber(item.views_count)} <span className="sr-only">vistas</span>
          </span>
          <span className="inline-flex items-center gap-1" title="Favoritos">
            <Heart className="size-3.5" aria-hidden="true" />
            {formatNumber(item.favorites_count)} <span className="sr-only">favoritos</span>
          </span>
          <span className="inline-flex items-center gap-1" title="Conversaciones">
            <MessageCircle className="size-3.5" aria-hidden="true" />
            {formatNumber(item.conversations_count)} <span className="sr-only">conversaciones</span>
          </span>
          {left !== null ? (
            <span
              className={cn(
                "inline-flex items-center gap-1",
                left <= 3 && "font-medium text-warning",
              )}
            >
              <Clock className="size-3.5" aria-hidden="true" />
              {left > 0 ? `Vence en ${left} ${left === 1 ? "día" : "días"}` : "Vence hoy"}
            </span>
          ) : (
            <span>Actualizada {formatRelative(item.updated_at)}</span>
          )}
        </div>
        {item.status === "hidden" && item.hidden_reason ? (
          <p className="text-[13px] text-destructive">Motivo: {item.hidden_reason}</p>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          {primary ? (
            <Button asChild size="sm" variant={item.status === "draft" ? "default" : "outline"}>
              <Link to={primary.to}>
                <primary.icon aria-hidden="true" />
                {primary.label}
              </Link>
            </Button>
          ) : null}
          {item.status === "expired" ? (
            <Button size="sm" onClick={() => onAction("renew")} disabled={busy}>
              <RefreshCw aria-hidden="true" /> Renovar
            </Button>
          ) : null}
          {item.status === "paused" ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onAction("resume")}
              disabled={busy}
            >
              <Play aria-hidden="true" /> Reanudar
            </Button>
          ) : null}
          {item.status !== "sold" ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label="Más acciones">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {SELLABLE.has(item.status) ? (
                  <DropdownMenuItem onSelect={onSell}>
                    <Store aria-hidden="true" /> Marcar como vendida
                  </DropdownMenuItem>
                ) : null}
                {item.status === "active" ? (
                  <DropdownMenuItem onSelect={() => onAction("pause")}>
                    <Pause aria-hidden="true" /> Pausar
                  </DropdownMenuItem>
                ) : null}
                {PUBLIC.has(item.status) ? (
                  <DropdownMenuItem asChild>
                    <Link to={listingPath(item)}>
                      <Eye aria-hidden="true" /> Ver publicación
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                  <Trash2 aria-hidden="true" /> Eliminar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export default function MyListingsPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get("estado") as ListingStatus | null) ?? null;
  const page = Math.max(1, Number(params.get("pagina")) || 1);
  const query = useMyListings(status, page);
  const action = useListingAction();
  const remove = useDeleteListing();
  const [toDelete, setToDelete] = useState<MyListingItem | null>(null);
  const [toSell, setToSell] = useState<MyListingItem | null>(null);

  const counts = query.data?.counts ?? {};
  const totalAll = Object.values(counts).reduce((a, b) => a + b, 0);

  async function runAction(item: MyListingItem, act: ListingAction) {
    try {
      await action.mutateAsync({ id: item.id, action: act });
      const messages: Record<ListingAction, string> = {
        pause: "Pausaste la publicación. No aparecerá en las búsquedas.",
        resume: "¡Tu publicación está activa de nuevo!",
        renew: "Renovada por 60 días más.",
        publish: "¡Publicada!",
      };
      toast.success(messages[act]);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="container-page pb-12">
      <title>Mis publicaciones · Ecológica</title>
      <PageHeader
        title="Mis publicaciones"
        description="Administra lo que vendes: edita, pausa, renueva o marca como vendido."
        actions={
          <Button asChild>
            <Link to="/vender">
              <Plus aria-hidden="true" /> Publicar
            </Link>
          </Button>
        }
      />

      <div className="-mx-4 mb-5 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div role="tablist" aria-label="Filtrar por estado" className="flex min-w-max gap-1.5">
          {TABS.map((tab) => {
            const count = tab.status ? (counts[tab.status] ?? 0) : totalAll;
            if (
              tab.status &&
              !count &&
              tab.status !== "active" &&
              tab.status !== "draft" &&
              status !== tab.status
            ) {
              return null;
            }
            const selected = status === tab.status;
            return (
              <button
                key={tab.label}
                role="tab"
                aria-selected={selected}
                type="button"
                onClick={() => setParams(tab.status ? { estado: tab.status } : {})}
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular",
                    selected ? "bg-white/20" : "bg-muted",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {query.isPending ? (
        <ul className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <li key={i} className="flex gap-4 rounded-lg border bg-card p-4">
              <Skeleton className="aspect-[4/3] w-32 rounded-md" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </li>
          ))}
        </ul>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          icon={Package}
          title={
            status ? "No tienes publicaciones en este estado" : "Todavía no has publicado nada"
          }
          description={
            status
              ? "Prueba con otra pestaña."
              : "Ese televisor o esa lavadora que ya no usas puede ser justo lo que alguien busca."
          }
          action={
            <Button asChild>
              <Link to="/vender">
                <Plus aria-hidden="true" /> Publicar mi primer aparato
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <ul className={cn("space-y-3", query.isPlaceholderData && "opacity-60")}>
            {query.data.items.map((item) => (
              <Row
                key={item.id}
                item={item}
                busy={action.isPending}
                onAction={(act) => void runAction(item, act)}
                onDelete={() => setToDelete(item)}
                onSell={() => setToSell(item)}
              />
            ))}
          </ul>
          <Pagination
            className="mt-8"
            page={query.data.page}
            pages={query.data.pages}
            onChange={(p) => {
              const next = new URLSearchParams(params);
              next.set("pagina", String(p));
              setParams(next);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </>
      )}

      {toSell ? (
        <MarkSoldDialog
          open
          onOpenChange={(open) => !open && setToSell(null)}
          listingId={toSell.id}
          listingTitle={toSell.title ?? ""}
          price={toSell.price}
        />
      ) : null}

      <AlertDialog open={Boolean(toDelete)} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar esta publicación?</AlertDialogTitle>
            <AlertDialogDescription>
              «{toDelete?.title || "Borrador sin título"}» dejará de verse y no podrás recuperarla.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={async () => {
                if (!toDelete) return;
                try {
                  await remove.mutateAsync(toDelete.id);
                  toast.success("Publicación eliminada");
                } catch (err) {
                  toast.error(errorMessage(err));
                }
                setToDelete(null);
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
