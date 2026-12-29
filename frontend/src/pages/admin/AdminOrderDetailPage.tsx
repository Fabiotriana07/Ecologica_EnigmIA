import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Package,
  StickyNote,
  Truck,
  XCircle,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";

import { Field, FormError } from "@/components/common/Field";
import { ErrorState, FullPageSpinner, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { adminApi, useAdminAction, useAdminOrder } from "@/features/admin/api";
import { ReasonDialog } from "@/features/admin/components";
import { OrderStatusBadge } from "@/features/products/components/badges";
import { OrderEvents, OrderProgress } from "@/features/shop/OrderTimeline";
import { ApiError, errorMessage } from "@/lib/api";
import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/constants";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { adminProductPath } from "@/lib/paths";
import NotFoundPage from "@/pages/NotFoundPage";

function ShipDialog({
  open,
  onOpenChange,
  code,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  code: string;
}) {
  const ship = useAdminAction(adminApi.shipOrder);
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await ship.mutateAsync({ code, carrier, tracking_number: tracking, tracking_url: url });
      toast.success("Pedido marcado como enviado. Le avisamos al cliente.");
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enviar pedido {code}</DialogTitle>
          <DialogDescription>
            Si va por transportadora, agrega la guía para que el cliente lo rastree. Si lo lleva
            nuestro equipo, déjalo en blanco.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormError message={error} />
          <Field label="Transportadora" optional>
            <Input
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
              placeholder="Servientrega, Coordinadora…"
            />
          </Field>
          <Field label="Número de guía" optional>
            <Input value={tracking} onChange={(e) => setTracking(e.target.value)} />
          </Field>
          <Field label="Enlace de rastreo" optional description="Debe empezar por https://">
            <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={ship.isPending}>
              {ship.isPending ? <Spinner label="Guardando" /> : <Truck aria-hidden="true" />}
              Marcar como enviado
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminOrderDetailPage() {
  const { code = "" } = useParams();
  const order = useAdminOrder(code);
  const prepare = useAdminAction(adminApi.prepareOrder);
  const deliver = useAdminAction(adminApi.deliverOrder);
  const cancel = useAdminAction(adminApi.cancelOrder);
  const note = useAdminAction(adminApi.addNote);
  const resolve = useAdminAction(adminApi.resolveReview);
  const [dialog, setDialog] = useState<"ship" | "cancel" | "note" | "resolve" | null>(null);

  if (order.isPending) return <FullPageSpinner />;
  if (order.isError) {
    if (order.error instanceof ApiError && order.error.status === 404) return <NotFoundPage />;
    return <ErrorState onRetry={() => order.refetch()} />;
  }
  const o = order.data;
  const run = (promise: Promise<unknown>, done: string) =>
    promise.then(() => toast.success(done)).catch((err: unknown) => toast.error(errorMessage(err)));
  const needsReview = o.needs_review;

  return (
    <div className="space-y-5">
      <title>{`Pedido ${o.code} · Panel`}</title>
      <Link
        to="/admin/pedidos"
        className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Pedidos
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-bold">
            Pedido {o.code} <OrderStatusBadge status={o.status} className="text-sm" />
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatDate(o.created_at)} · {formatTime(o.created_at)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {o.status === "paid" ? (
            <Button
              onClick={() =>
                void run(prepare.mutateAsync({ code: o.code }), "Pedido en preparación")
              }
              disabled={prepare.isPending}
            >
              <Package aria-hidden="true" /> Alistar
            </Button>
          ) : null}
          {o.status === "paid" || o.status === "preparing" ? (
            <Button
              variant={o.status === "preparing" ? "default" : "outline"}
              onClick={() => setDialog("ship")}
            >
              <Truck aria-hidden="true" /> Enviar
            </Button>
          ) : null}
          {o.status === "shipped" ? (
            <Button
              onClick={() => void run(deliver.mutateAsync({ code: o.code }), "Pedido entregado")}
              disabled={deliver.isPending}
            >
              <CheckCircle2 aria-hidden="true" /> Marcar entregado
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => setDialog("note")}>
            <StickyNote aria-hidden="true" /> Nota interna
          </Button>
          {["pending_payment", "paid", "preparing"].includes(o.status) ? (
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={() => setDialog("cancel")}
            >
              <XCircle aria-hidden="true" /> Cancelar
            </Button>
          ) : null}
        </div>
      </div>

      {needsReview ? (
        <div className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm font-medium text-destructive">
            <AlertTriangle className="size-4" aria-hidden="true" /> Este pedido necesita revisión:
            mira el historial (pago o reembolso).
          </p>
          <Button size="sm" variant="outline" onClick={() => setDialog("resolve")}>
            Marcar como revisado
          </Button>
        </div>
      ) : null}

      <section className="rounded-xl border bg-card p-5">
        <OrderProgress status={o.status} />
        {o.tracking_number || o.carrier ? (
          <p className="mt-4 text-sm text-muted-foreground">
            {o.carrier ?? "Transportadora"}
            {o.tracking_number ? ` · guía ${o.tracking_number}` : ""}
          </p>
        ) : null}
        {o.cancel_reason ? (
          <p className="mt-3 text-sm">Motivo de cancelación: {o.cancel_reason}</p>
        ) : null}
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-xl border bg-card">
          <h2 className="border-b px-5 py-3 font-semibold">Productos</h2>
          <ul className="divide-y">
            {o.items.map((item) => (
              <li key={item.id} className="flex gap-4 p-4 text-sm">
                <div className="size-14 shrink-0 overflow-hidden rounded-md bg-muted">
                  {item.image ? (
                    <img src={item.image} alt="" className="size-full object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  {item.product_id ? (
                    <Link
                      to={adminProductPath(item.product_id)}
                      className="font-medium hover:underline"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    <span className="font-medium">{item.title}</span>
                  )}
                  <p className="text-muted-foreground">
                    {item.quantity} × {formatPrice(item.unit_price)}
                  </p>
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
              <dd className="tabular">{formatPrice(o.shipping_cost)}</dd>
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
              <MapPin className="size-4 text-primary" aria-hidden="true" /> Entregar a
            </h2>
            <p className="mt-2 font-medium">{o.address.recipient_name}</p>
            <p>
              <a href={`tel:${o.address.phone}`} className="text-primary underline">
                {o.address.phone}
              </a>
            </p>
            <p className="text-muted-foreground">
              {o.address.address_line}
              {o.address.address_extra ? `, ${o.address.address_extra}` : ""}
            </p>
            <p className="text-muted-foreground">
              {o.address.neighborhood ? `${o.address.neighborhood} · ` : ""}
              {o.address.city_name}, {o.address.department_name}
            </p>
            {o.address.notes ? <p className="mt-2">Indicaciones: {o.address.notes}</p> : null}
            {o.customer_note ? <p className="mt-2">Nota del cliente: {o.customer_note}</p> : null}
          </section>
          <section className="rounded-xl border bg-card p-5 text-sm">
            <h2 className="font-semibold">Pagos</h2>
            <ul className="mt-2 space-y-2">
              {o.payments.map((p) => (
                <li key={p.reference}>
                  <div className="flex justify-between gap-2">
                    <span className="font-medium">{PAYMENT_STATUS_LABELS[p.status]}</span>
                    <span className="text-muted-foreground">
                      {p.payment_method
                        ? (PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method)
                        : p.provider}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Ref. {p.reference} · {formatDate(p.created_at, { year: undefined })}{" "}
                    {formatTime(p.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-xl border bg-card p-5">
            <h2 className="mb-4 font-semibold">Historial (incluye notas internas)</h2>
            <OrderEvents events={o.events} />
          </section>
        </div>
      </div>

      <ShipDialog
        open={dialog === "ship"}
        onOpenChange={(open) => !open && setDialog(null)}
        code={o.code}
      />
      {dialog === "cancel" ? (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          title={`Cancelar pedido ${o.code}`}
          description={
            o.status === "pending_payment"
              ? "El inventario vuelve a estar disponible y le avisamos al cliente."
              : "El pedido ya está pagado: el inventario vuelve y debes hacer el reembolso en el panel de Wompi."
          }
          confirmLabel="Cancelar pedido"
          pending={cancel.isPending}
          onConfirm={async (reason) => {
            try {
              await cancel.mutateAsync({ code: o.code, reason });
              toast.success("Pedido cancelado");
              setDialog(null);
            } catch (err) {
              toast.error(errorMessage(err));
            }
          }}
        />
      ) : null}
      {dialog === "note" || dialog === "resolve" ? (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          title={dialog === "note" ? "Nota interna" : "Cerrar la revisión"}
          description={
            dialog === "note"
              ? "Solo la ve el equipo. Queda en el historial del pedido."
              : "Cuenta qué se hizo (p. ej. «Reembolso hecho en Wompi el 29/12»)."
          }
          confirmLabel={dialog === "note" ? "Guardar nota" : "Marcar como revisado"}
          pending={note.isPending || resolve.isPending}
          onConfirm={async (text) => {
            try {
              if (dialog === "note") await note.mutateAsync({ code: o.code, note: text });
              else await resolve.mutateAsync({ code: o.code, note: text });
              toast.success("Guardado");
              setDialog(null);
            } catch (err) {
              toast.error(errorMessage(err));
            }
          }}
        />
      ) : null}
    </div>
  );
}
