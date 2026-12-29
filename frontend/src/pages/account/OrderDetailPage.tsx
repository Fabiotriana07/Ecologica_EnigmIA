import {
  ArrowLeft,
  CreditCard,
  ExternalLink,
  MapPin,
  MessageCircle,
  Star,
  Truck,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";

import { RatingStars } from "@/components/common/RatingStars";
import { ErrorState, FullPageSpinner, Spinner } from "@/components/common/States";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { AskStoreDialog } from "@/features/chat/components/AskStoreDialog";
import { OrderStatusBadge } from "@/features/products/components/badges";
import { goToCheckout, useCancelOrder, useOrder, usePayOrder } from "@/features/shop/api";
import { OrderEvents, OrderProgress } from "@/features/shop/OrderTimeline";
import { ReviewDialog } from "@/features/shop/ReviewDialog";
import { ApiError, errorMessage } from "@/lib/api";
import {
  CONDITION_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  type Condition,
} from "@/lib/constants";
import { formatDate, formatPrice, formatRelative, formatTime } from "@/lib/format";
import { productPath } from "@/lib/paths";
import NotFoundPage from "@/pages/NotFoundPage";
import type { OrderItem } from "@/types";

export default function OrderDetailPage() {
  const { code = "" } = useParams();
  const order = useOrder(code);
  const pay = usePayOrder();
  const cancel = useCancelOrder();
  const [reviewing, setReviewing] = useState<OrderItem | null>(null);

  if (order.isPending) return <FullPageSpinner />;
  if (order.isError) {
    if (order.error instanceof ApiError && order.error.status === 404) return <NotFoundPage />;
    return <ErrorState onRetry={() => order.refetch()} />;
  }
  const o = order.data;

  async function payNow() {
    try {
      goToCheckout(await pay.mutateAsync(o.code));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <title>{`Pedido ${o.code} · Ecológica`}</title>
      <Link
        to="/cuenta/pedidos"
        className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Mis pedidos
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex flex-wrap items-center gap-3 text-2xl font-bold">
            Pedido {o.code} <OrderStatusBadge status={o.status} className="text-sm" />
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Hecho el {formatDate(o.created_at)} a las {formatTime(o.created_at)}
          </p>
        </div>
        <AskStoreDialog
          orderCode={o.code}
          about={`Sobre tu pedido ${o.code}`}
          trigger={(open) => (
            <Button variant="outline" onClick={open}>
              <MessageCircle aria-hidden="true" /> Escribir a la tienda
            </Button>
          )}
        />
      </div>

      {o.status === "pending_payment" ? (
        <div className="flex flex-col gap-3 rounded-xl border border-highlight/50 bg-highlight/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <strong className="font-semibold">Falta el pago.</strong>{" "}
            {o.payment_expires_at
              ? `Apartamos tus productos hasta ${formatTime(o.payment_expires_at)} (${formatRelative(o.payment_expires_at)}).`
              : null}
          </p>
          <div className="flex gap-2">
            {o.can_pay ? (
              <Button onClick={() => void payNow()} disabled={pay.isPending}>
                {pay.isPending ? (
                  <Spinner label="Abriendo pasarela" />
                ) : (
                  <CreditCard aria-hidden="true" />
                )}
                Pagar {formatPrice(o.total)}
              </Button>
            ) : null}
            {o.can_cancel ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost">Cancelar pedido</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Cancelar el pedido {o.code}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Liberamos los productos para que otras personas los puedan comprar.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Volver</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() =>
                        cancel.mutate(o.code, {
                          onSuccess: () => toast.success("Pedido cancelado"),
                          onError: (err) => toast.error(errorMessage(err)),
                        })
                      }
                    >
                      Sí, cancelar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : null}
          </div>
        </div>
      ) : null}

      <section className="rounded-xl border bg-card p-5">
        <OrderProgress status={o.status} />
        {o.status === "shipped" || o.tracking_number ? (
          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-lg bg-secondary/60 px-4 py-3 text-sm">
            <Truck className="size-5 text-primary" aria-hidden="true" />
            <span>
              {o.carrier ? `${o.carrier}` : "Transportadora"}
              {o.tracking_number ? ` · guía ${o.tracking_number}` : ""}
            </span>
            {o.tracking_url ? (
              <a
                href={o.tracking_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary underline"
              >
                Rastrear en la transportadora{" "}
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        ) : null}
        {o.cancel_reason ? (
          <p className="mt-4 text-sm text-muted-foreground">Motivo: {o.cancel_reason}</p>
        ) : null}
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-xl border bg-card">
          <h2 className="border-b px-5 py-3 font-semibold">Productos</h2>
          <ul className="divide-y">
            {o.items.map((item) => (
              <li key={item.id} className="flex gap-4 p-4">
                <div className="size-16 shrink-0 overflow-hidden rounded-md bg-muted">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt=""
                      className="size-full object-cover"
                      loading="lazy"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  {item.product_id && item.slug ? (
                    <Link
                      to={productPath({ id: item.product_id, slug: item.slug })}
                      className="font-medium hover:underline"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    <span className="font-medium">{item.title}</span>
                  )}
                  <p className="text-sm text-muted-foreground">
                    {item.quantity} × {formatPrice(item.unit_price)}
                    {item.condition && item.condition in CONDITION_LABELS
                      ? ` · ${CONDITION_LABELS[item.condition as Condition]}`
                      : ""}
                  </p>
                  {item.review ? (
                    <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      Tu opinión: <RatingStars value={item.review.rating} />
                    </p>
                  ) : item.can_review ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2"
                      onClick={() => setReviewing(item)}
                    >
                      <Star aria-hidden="true" /> Calificar
                    </Button>
                  ) : null}
                </div>
                <span className="font-semibold tabular">{formatPrice(item.line_total)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t px-5 py-4 text-sm">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd className="tabular">{formatPrice(o.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Envío</dt>
              <dd className="tabular">
                {o.shipping_cost ? formatPrice(o.shipping_cost) : "Gratis"}
              </dd>
            </div>
            <div className="flex justify-between pt-1 text-base font-bold">
              <dt>Total</dt>
              <dd className="tabular">{formatPrice(o.total)}</dd>
            </div>
          </dl>
        </section>

        <div className="space-y-5">
          <section className="rounded-xl border bg-card p-5 text-sm">
            <h2 className="flex items-center gap-2 font-semibold">
              <MapPin className="size-4 text-primary" aria-hidden="true" /> Entrega
            </h2>
            <p className="mt-2 font-medium">{o.address.recipient_name}</p>
            <p className="text-muted-foreground">
              {o.address.address_line}
              {o.address.address_extra ? `, ${o.address.address_extra}` : ""}
            </p>
            <p className="text-muted-foreground">
              {o.address.neighborhood ? `${o.address.neighborhood} · ` : ""}
              {o.address.city_name}, {o.address.department_name}
            </p>
            <p className="text-muted-foreground">{o.address.phone}</p>
            {o.customer_note ? <p className="mt-2">Nota: {o.customer_note}</p> : null}
          </section>
          {o.payments.length ? (
            <section className="rounded-xl border bg-card p-5 text-sm">
              <h2 className="font-semibold">Pagos</h2>
              <ul className="mt-2 space-y-1.5">
                {o.payments.map((p) => (
                  <li key={p.reference} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">
                      {p.payment_method
                        ? (PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method)
                        : "Pasarela"}
                    </span>
                    <span className="font-medium">{PAYMENT_STATUS_LABELS[p.status]}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="rounded-xl border bg-card p-5">
            <h2 className="mb-4 font-semibold">Historial</h2>
            <OrderEvents events={o.events} />
          </section>
        </div>
      </div>

      {reviewing ? (
        <ReviewDialog
          open
          onOpenChange={(open) => !open && setReviewing(null)}
          orderCode={o.code}
          itemId={reviewing.id}
          productTitle={reviewing.title}
        />
      ) : null}
    </div>
  );
}
