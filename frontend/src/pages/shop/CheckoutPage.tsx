import { CreditCard, Lock, MapPin, Plus } from "lucide-react";
import { useState } from "react";
import { Link, Navigate } from "react-router";

import { Field, FormError } from "@/components/common/Field";
import { FullPageSpinner, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth/auth-context";
import { cart, useCartLines } from "@/features/cart/cart";
import { ProductPhoto } from "@/features/products/components/ProductPhoto";
import { AddressForm } from "@/features/shop/AddressForm";
import { goToCheckout, useAddresses, useCreateOrder, useQuote } from "@/features/shop/api";
import { ApiError, errorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Address } from "@/types";

function AddressOption({
  address,
  selected,
  onSelect,
}: {
  address: Address;
  selected: boolean;
  onSelect: () => void;
}) {
  const deliverable = Boolean(address.shipping);
  return (
    <label
      className={cn(
        "flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
        selected ? "border-primary bg-secondary/60" : "hover:border-foreground/25",
        !deliverable && "cursor-not-allowed opacity-60",
      )}
    >
      <input
        type="radio"
        name="address"
        className="mt-1 accent-[var(--primary)]"
        checked={selected}
        disabled={!deliverable}
        onChange={onSelect}
      />
      <span className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">
          {address.label ? `${address.label} · ` : ""}
          {address.recipient_name}
        </span>
        <span className="block text-muted-foreground">
          {address.address_line}
          {address.address_extra ? `, ${address.address_extra}` : ""}
          {address.neighborhood ? ` · ${address.neighborhood}` : ""}
        </span>
        <span className="block text-muted-foreground">
          {address.city.name}, {address.city.department} · {address.phone}
        </span>
        <span
          className={cn(
            "mt-1 block font-medium",
            deliverable ? "text-primary" : "text-destructive",
          )}
        >
          {address.shipping
            ? `Envío ${address.shipping.price ? formatPrice(address.shipping.price) : "gratis"} · ${address.shipping.days_min}–${address.shipping.days_max} días hábiles`
            : "No hacemos envíos a esta ciudad todavía"}
        </span>
      </span>
    </label>
  );
}

export default function CheckoutPage() {
  const { user } = useAuth();
  const lines = useCartLines();
  const { data: addresses, isPending: loadingAddresses } = useAddresses();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const createOrder = useCreateOrder();

  const deliverable = addresses?.filter((a) => a.shipping) ?? [];
  const fallback = deliverable.find((a) => a.is_default) ?? deliverable[0];
  const address = addresses?.find((a) => a.id === selectedId) ?? fallback ?? null;
  const quote = useQuote(lines, address?.city.id ?? null);
  const q = quote.data;

  if (!lines.length && !createOrder.isSuccess) return <Navigate to="/carrito" replace />;
  if (loadingAddresses) return <FullPageSpinner />;

  const showForm = adding || !addresses?.length;

  async function pay() {
    if (!address) return;
    setError(null);
    try {
      const created = await createOrder.mutateAsync({
        items: lines,
        address_id: address.id,
        customer_note: note.trim() || null,
      });
      cart.clear();
      goToCheckout(created.checkout);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).some((k) => k.startsWith("items."))) {
        setError("Algo cambió en tu carrito (precio o disponibilidad). Revísalo antes de pagar.");
        void quote.refetch();
      } else {
        setError(errorMessage(err));
      }
    }
  }

  return (
    <div className="container-page py-6 md:py-10">
      <title>Finalizar compra · Ecológica</title>
      <h1 className="text-2xl font-bold md:text-3xl">Finalizar compra</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
        <div className="space-y-6">
          <section className="rounded-xl border bg-card p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <MapPin className="size-5 text-primary" aria-hidden="true" /> ¿Dónde lo entregamos?
            </h2>
            {showForm ? (
              <div className="mt-4">
                <AddressForm
                  defaultName={user?.full_name}
                  defaultPhone={user?.phone}
                  submitLabel="Usar esta dirección"
                  onCancel={addresses?.length ? () => setAdding(false) : undefined}
                  onSaved={(saved) => {
                    setSelectedId(saved.id);
                    setAdding(false);
                  }}
                />
              </div>
            ) : (
              <div className="mt-4 space-y-3" role="radiogroup" aria-label="Direcciones guardadas">
                {addresses?.map((a) => (
                  <AddressOption
                    key={a.id}
                    address={a}
                    selected={address?.id === a.id}
                    onSelect={() => setSelectedId(a.id)}
                  />
                ))}
                <Button variant="outline" onClick={() => setAdding(true)}>
                  <Plus aria-hidden="true" /> Agregar otra dirección
                </Button>
              </div>
            )}
          </section>

          <section className="rounded-xl border bg-card p-5">
            <Field label="Nota para el pedido" optional counter={{ value: note.length, max: 300 }}>
              <Textarea
                rows={2}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ej.: entregar después de las 2 p. m."
              />
            </Field>
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border bg-card p-5 shadow-(--shadow-card)">
            <h2 className="text-lg font-bold">Tu pedido</h2>
            <ul className="mt-4 space-y-3">
              {q?.lines.map((line) => (
                <li key={line.product_id} className="flex gap-3 text-sm">
                  <div className="w-14 shrink-0 overflow-hidden rounded-md">
                    <ProductPhoto cover={line.cover} alt="" sizes="56px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2">{line.title}</p>
                    <p className="text-muted-foreground">x{line.quantity}</p>
                    {line.issue ? <p className="text-destructive">{line.issue}</p> : null}
                  </div>
                  <span className="font-medium tabular">{formatPrice(line.line_total)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t pt-4 text-sm">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="tabular">{q ? formatPrice(q.subtotal) : "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Envío{address ? ` a ${address.city.name}` : ""}</dt>
                <dd className="tabular">
                  {q?.shipping
                    ? q.shipping.price
                      ? formatPrice(q.shipping.price)
                      : "Gratis"
                    : "—"}
                </dd>
              </div>
              <div className="flex justify-between border-t pt-3 text-base font-bold">
                <dt>Total a pagar</dt>
                <dd className="tabular">{q ? formatPrice(q.total) : "—"}</dd>
              </div>
            </dl>
            <FormError message={error} className="mt-4" />
            {q?.issues.length ? (
              <p className="mt-3 text-sm text-destructive">
                {q.issues[0]}{" "}
                <Link to="/carrito" className="font-medium underline">
                  Revisar carrito
                </Link>
              </p>
            ) : null}
            <Button
              size="lg"
              className="mt-5 w-full"
              onClick={() => void pay()}
              disabled={!address || !q?.can_checkout || createOrder.isPending}
            >
              {createOrder.isPending ? (
                <Spinner label="Creando pedido" />
              ) : (
                <CreditCard aria-hidden="true" />
              )}
              Pagar {q ? formatPrice(q.total) : ""}
            </Button>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              <Lock className="mr-1 inline size-3.5 align-[-2px]" aria-hidden="true" />
              Te llevamos a la pasarela segura de Wompi: tarjeta, PSE, Nequi y más. Tienes 60
              minutos para pagar; mientras tanto apartamos tus productos.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
