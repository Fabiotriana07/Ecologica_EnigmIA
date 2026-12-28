import {
  AlertTriangle,
  Calendar,
  Clock,
  Eye,
  HandCoins,
  Heart,
  MapPin,
  MessageCircle,
  Pencil,
  ShieldCheck,
  Share2,
  ShieldAlert,
  Smartphone,
  Store,
  Truck,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import { ErrorState, FullPageSpinner } from "@/components/common/States";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { useListing, useSimilar } from "@/features/browse/api";
import { ContactDialog, OfferDialog } from "@/features/chat/components/ChatDialogs";
import {
  ConditionBadge,
  FunctionalBadge,
  HighlightBadge,
  StatusBadge,
} from "@/features/listings/components/badges";
import { Gallery } from "@/features/listings/components/Gallery";
import { FavoriteButton } from "@/features/favorites/FavoriteButton";
import { renderFavorite } from "@/features/favorites/favorite-action";
import { ListingGrid } from "@/features/listings/components/ListingGrid";
import { SellerCard } from "@/features/listings/components/SellerCard";
import { ReportButton } from "@/features/reports/ReportDialog";
import { MarkSoldDialog } from "@/features/sales/MarkSoldDialog";
import { ApiError } from "@/lib/api";
import { DELIVERY_LABELS, type DeliveryOption } from "@/lib/constants";
import { formatDate, formatNumber, formatPrice, formatRelative } from "@/lib/format";
import { editListingPath, listingPath } from "@/lib/paths";
import { cn } from "@/lib/utils";
import NotFoundPage from "@/pages/NotFoundPage";
import type { ListingDetail } from "@/types";

const SAFETY_TIPS = [
  "Revisa el aparato conectado y funcionando antes de pagar.",
  "Encuéntrate en un lugar público y de día, o pide que te lo muestren en video.",
  "Nunca hagas pagos por adelantado ni compartas códigos de verificación.",
  "Desconfía de precios demasiado bajos o de quien tenga mucha prisa.",
];

function StatusBanner({ listing }: { listing: ListingDetail }) {
  const config: Partial<Record<string, { tone: string; text: ReactNode }>> = {
    reserved: {
      tone: "bg-cond-fair-bg text-cond-fair-fg",
      text: "Está reservado para otra persona. Aún puedes escribirle por si la venta no se concreta.",
    },
    sold: {
      tone: "bg-cond-good-bg text-cond-good-fg",
      text: `Se vendió${listing.sold_at ? ` el ${formatDate(listing.sold_at)}` : ""}. ¡Mira otras opciones parecidas abajo!`,
    },
    paused: {
      tone: "bg-muted text-muted-foreground",
      text: "Pausaste esta publicación: no aparece en las búsquedas.",
    },
    expired: {
      tone: "bg-muted text-muted-foreground",
      text: "Esta publicación venció. Renuévala desde «Mis publicaciones».",
    },
    draft: { tone: "bg-muted text-muted-foreground", text: "Es un borrador: solo tú lo ves." },
    hidden: {
      tone: "bg-destructive/10 text-destructive",
      text: `Oculta por moderación${listing.hidden_reason ? `: ${listing.hidden_reason}` : "."}`,
    },
  };
  const c = config[listing.status];
  if (!c) return null;
  return (
    <div
      role="status"
      className={cn(
        "mb-5 flex items-start gap-2.5 rounded-lg px-4 py-3 text-sm font-medium",
        c.tone,
      )}
    >
      <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {c.text}
    </div>
  );
}

function share(listing: ListingDetail) {
  const url = `${window.location.origin}${listingPath(listing)}`;
  const title = listing.title ?? "Publicación en Ecológica";
  if (navigator.share) {
    navigator.share({ title, url }).catch(() => undefined);
    return;
  }
  navigator.clipboard
    .writeText(url)
    .then(() => toast.success("Enlace copiado"))
    .catch(() => toast.error("No pudimos copiar el enlace"));
}

function Actions({ listing, compact = false }: { listing: ListingDetail; compact?: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { status } = useAuth();
  const [selling, setSelling] = useState(false);
  if (listing.is_owner) {
    const sellable = ["active", "reserved", "paused"].includes(listing.status);
    return (
      <div className={compact ? "flex gap-2" : "flex flex-col gap-2"}>
        {listing.permissions.can_edit ? (
          <Button asChild size="lg">
            <Link to={editListingPath(listing.id, 2)}>
              <Pencil aria-hidden="true" /> {compact ? "Editar" : "Editar publicación"}
            </Link>
          </Button>
        ) : null}
        {sellable && !compact ? (
          <Button size="lg" variant="secondary" onClick={() => setSelling(true)}>
            <Store aria-hidden="true" /> Marcar como vendida
          </Button>
        ) : null}
        {selling ? (
          <MarkSoldDialog
            open
            onOpenChange={(open) => !open && setSelling(false)}
            listingId={listing.id}
            listingTitle={listing.title ?? ""}
            price={listing.price}
          />
        ) : null}
        {!compact ? (
          <Button asChild variant="outline" size="lg">
            <Link to="/mis-publicaciones">Ir a mis publicaciones</Link>
          </Button>
        ) : null}
      </div>
    );
  }
  const next = encodeURIComponent(location.pathname);
  const { permissions } = listing;
  if (!permissions.can_contact) return null;

  if (status !== "authenticated") {
    return (
      <div className="flex flex-col gap-2">
        <Button asChild size="lg">
          <Link to={`/ingresar?next=${next}`}>
            <MessageCircle aria-hidden="true" /> {compact ? "Contactar" : "Ingresa para contactar"}
          </Link>
        </Button>
      </div>
    );
  }

  const minOffer = listing.price ? Math.ceil((listing.price * 0.5) / 1000) * 1000 : 0;
  return (
    <div className={compact ? "flex gap-2" : "flex flex-col gap-2"}>
      <ContactDialog
        listingId={listing.id}
        listingTitle={listing.title ?? ""}
        trigger={
          <Button size="lg" className={compact ? "" : "w-full"}>
            <MessageCircle aria-hidden="true" /> {compact ? "Contactar" : "Escribir al vendedor"}
          </Button>
        }
      />
      {!compact && permissions.can_offer && listing.price ? (
        <OfferDialog
          listingId={listing.id}
          price={listing.price}
          minOffer={minOffer}
          onDone={(conversationId) => navigate(`/mensajes/${conversationId}`)}
          trigger={
            <Button size="lg" variant="outline" className="w-full">
              <HandCoins aria-hidden="true" /> Hacer una oferta
            </Button>
          }
        />
      ) : null}
      {!compact && listing.whatsapp_url ? (
        <Button asChild size="lg" variant="ghost">
          <a href={listing.whatsapp_url} target="_blank" rel="noopener noreferrer">
            <Smartphone aria-hidden="true" /> Escribir por WhatsApp
          </a>
        </Button>
      ) : null}
    </div>
  );
}

export default function ListingDetailPage() {
  const { id, slug } = useParams();
  const listingId = Number(id);
  const valid = Number.isInteger(listingId) && listingId > 0;
  const navigate = useNavigate();
  const query = useListing(valid ? listingId : null);
  const similar = useSimilar(valid && query.isSuccess ? listingId : null);
  const listing = query.data;

  // Corrige el slug a la versión canónica sin agregar entrada al historial.
  useEffect(() => {
    if (listing && slug !== listing.slug) navigate(listingPath(listing), { replace: true });
  }, [listing, slug, navigate]);

  if (!valid) return <NotFoundPage />;
  if (query.isPending) return <FullPageSpinner />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 404) return <NotFoundPage />;
    return (
      <div className="container-page py-12">
        <ErrorState onRetry={() => query.refetch()} />
      </div>
    );
  }
  if (!listing) return null;

  const title = listing.title ?? "Publicación";
  const delivery = (listing.delivery_options as DeliveryOption[]).map((d) => DELIVERY_LABELS[d]);

  return (
    <div className="container-page pt-4 pb-28 md:pt-6 md:pb-12">
      <title>{`${title} · ${listing.price ? formatPrice(listing.price) : ""} · Ecológica`}</title>
      <meta name="description" content={(listing.description ?? title).slice(0, 155)} />

      <Breadcrumb className="mb-4">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/">Inicio</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          {listing.breadcrumbs.map((b, i) => (
            <span key={b.id} className="contents">
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                {i === listing.breadcrumbs.length - 1 ? (
                  <BreadcrumbLink asChild>
                    <Link to={`/categoria/${b.slug}`}>{b.name}</Link>
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link to={`/categoria/${b.slug}`}>{b.name}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </span>
          ))}
          <BreadcrumbSeparator className="hidden md:list-item" />
          <BreadcrumbItem className="hidden min-w-0 md:inline-flex">
            <BreadcrumbPage className="truncate">{title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <StatusBanner listing={listing} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-10">
        <div className="min-w-0 space-y-8">
          <Gallery images={listing.images} title={title} icon={listing.category.icon} />

          {/* En móvil la info principal va justo después de la galería */}
          <div className="lg:hidden">
            <MainInfo listing={listing} />
          </div>

          <section>
            <h2 className="text-xl font-bold">Descripción</h2>
            <p className="mt-3 text-[15px] leading-relaxed whitespace-pre-line text-foreground/90">
              {listing.description}
            </p>
          </section>

          {listing.fault_description ? (
            <section className="rounded-lg border border-warning/40 bg-highlight/10 p-4">
              <h2 className="flex items-center gap-2 font-sans text-base font-semibold tracking-normal">
                <AlertTriangle className="size-4 text-warning" aria-hidden="true" /> Falla reportada
              </h2>
              <p className="mt-1.5 text-[15px]">{listing.fault_description}</p>
            </section>
          ) : null}

          <section>
            <h2 className="text-xl font-bold">Ficha técnica</h2>
            <dl className="mt-3 grid overflow-hidden rounded-lg border sm:grid-cols-2">
              {[
                ...(listing.brand ? [{ label: "Marca", display: listing.brand }] : []),
                ...(listing.model ? [{ label: "Modelo", display: listing.model }] : []),
                ...(listing.year
                  ? [{ label: "Año de compra", display: String(listing.year) }]
                  : []),
                ...listing.attributes.map((a) => ({ label: a.label, display: a.display })),
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex justify-between gap-4 border-b px-4 py-3 text-sm last:border-b-0 sm:odd:border-r sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0"
                >
                  <dt className="text-muted-foreground">{row.label}</dt>
                  <dd className="text-right font-medium">{row.display}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border p-4">
              <h3 className="flex items-center gap-2 font-sans text-sm font-semibold tracking-normal">
                <Truck className="size-4 text-primary" aria-hidden="true" /> Entrega
              </h3>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {delivery.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border p-4">
              <h3 className="flex items-center gap-2 font-sans text-sm font-semibold tracking-normal">
                <ShieldCheck className="size-4 text-primary" aria-hidden="true" /> Garantía
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                {listing.warranty_days
                  ? `El vendedor ofrece ${listing.warranty_days} días de garantía.`
                  : "Sin garantía del vendedor. Revisa bien el aparato al recibirlo."}
              </p>
            </div>
          </section>

          <section className="rounded-lg bg-secondary/60 p-5">
            <h2 className="flex items-center gap-2 font-sans text-base font-semibold tracking-normal">
              <ShieldCheck className="size-5 text-primary" aria-hidden="true" /> Compra con
              tranquilidad
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {SAFETY_TIPS.map((tip) => (
                <li key={tip} className="flex gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-2 size-1.5 shrink-0 rounded-full bg-primary"
                  />
                  {tip}
                </li>
              ))}
            </ul>
            <Link
              to="/ayuda/seguridad"
              className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
            >
              Más consejos de seguridad
            </Link>
          </section>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-4">
            <MainInfo listing={listing} />
          </div>
        </aside>
      </div>

      {similar.data?.length ? (
        <section className="mt-14">
          <h2 className="mb-5 text-2xl font-bold">Publicaciones parecidas</h2>
          <ListingGrid items={similar.data.slice(0, 4)} renderAction={renderFavorite} />
        </section>
      ) : null}

      {/* Barra fija en móvil */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t bg-background/95 pb-safe backdrop-blur md:hidden">
        <div className="container-page flex items-center gap-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg leading-tight font-bold tabular">
              {listing.price ? formatPrice(listing.price) : "Sin precio"}
            </p>
            <p className="truncate text-xs text-muted-foreground">{listing.city?.name}</p>
          </div>
          <div className="shrink-0">
            <Actions listing={listing} compact />
          </div>
        </div>
      </div>
    </div>
  );
}

function MainInfo({ listing }: { listing: ListingDetail }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-5 shadow-(--shadow-card)">
        <div className="flex flex-wrap items-center gap-2">
          <ConditionBadge condition={listing.condition} />
          {listing.status !== "active" ? <StatusBadge status={listing.status} /> : null}
        </div>
        <h1 className="mt-3 text-2xl leading-tight font-bold break-words">{listing.title}</h1>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="text-3xl font-bold tabular">
            {listing.price ? formatPrice(listing.price) : "Sin precio"}
          </p>
          {listing.previous_price ? (
            <p className="text-base text-muted-foreground tabular line-through">
              {formatPrice(listing.previous_price)}
            </p>
          ) : null}
          {listing.is_negotiable ? <HighlightBadge>Negociable</HighlightBadge> : null}
          {listing.previous_price ? <HighlightBadge>Bajó de precio</HighlightBadge> : null}
        </div>
        <div className="mt-4 space-y-2 text-sm text-muted-foreground">
          <FunctionalBadge status={listing.functional_status} className="text-foreground" />
          <p className="flex items-center gap-1.5">
            <MapPin className="size-4" aria-hidden="true" />
            {listing.city ? `${listing.city.name}, ${listing.city.department}` : "Sin ubicación"}
            {listing.neighborhood ? ` · ${listing.neighborhood}` : ""}
          </p>
          {listing.published_at ? (
            <p className="flex items-center gap-1.5">
              <Calendar className="size-4" aria-hidden="true" /> Publicado{" "}
              {formatRelative(listing.published_at)}
            </p>
          ) : null}
        </div>
        <div className="mt-5 hidden md:block">
          <Actions listing={listing} />
        </div>
        <div className="mt-4 flex items-center justify-between border-t pt-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1" title="Vistas">
              <Eye className="size-4" aria-hidden="true" /> {formatNumber(listing.views_count)}
            </span>
            <span className="inline-flex items-center gap-1" title="Favoritos">
              <Heart className="size-4" aria-hidden="true" />{" "}
              {formatNumber(listing.favorites_count)}
            </span>
            {listing.is_owner && listing.expires_at ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="size-4" aria-hidden="true" /> Vence{" "}
                {formatRelative(listing.expires_at)}
              </span>
            ) : null}
          </span>
          <span className="flex items-center gap-1">
            {listing.permissions.can_favorite ? (
              <FavoriteButton
                listingId={listing.id}
                isFavorite={Boolean(listing.is_favorite)}
                variant="inline"
              />
            ) : null}
            <button
              type="button"
              onClick={() => share(listing)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 font-medium text-foreground hover:bg-muted"
            >
              <Share2 className="size-4" aria-hidden="true" /> Compartir
            </button>
          </span>
        </div>
      </div>
      <SellerCard seller={listing.seller} />
      {listing.permissions.can_report ? (
        <div className="flex justify-end">
          <ReportButton
            targetType="listing"
            targetId={listing.id}
            targetLabel={<strong className="text-foreground">{listing.title}</strong>}
          />
        </div>
      ) : null}
    </div>
  );
}
