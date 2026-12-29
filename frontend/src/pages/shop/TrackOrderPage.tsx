import { PackageSearch, Truck } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Field, FormError } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OrderStatusBadge } from "@/features/products/components/badges";
import { trackOrder } from "@/features/shop/api";
import { OrderEvents, OrderProgress } from "@/features/shop/OrderTimeline";
import { errorMessage } from "@/lib/api";
import type { TrackResult } from "@/types";

export default function TrackOrderPage() {
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      setResult(await trackOrder(code.trim(), email.trim()));
    } catch (err) {
      setResult(null);
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="container-page max-w-2xl py-8 md:py-12">
      <title>Rastrear pedido · Ecológica</title>
      <div className="text-center">
        <PackageSearch className="mx-auto size-10 text-primary" aria-hidden="true" />
        <h1 className="mt-3 text-2xl font-bold md:text-3xl">Rastrea tu pedido</h1>
        <p className="mt-2 text-muted-foreground">
          Escribe el código del pedido (está en el correo de confirmación) y el correo con el que
          compraste.
        </p>
      </div>
      <form onSubmit={submit} className="mt-8 space-y-4 rounded-xl border bg-card p-5">
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Código del pedido">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="EC-7K3M9Q"
              autoCapitalize="characters"
              required
            />
          </Field>
          <Field label="Correo">
            <Input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
        </div>
        <Button type="submit" className="w-full" disabled={pending || !code || !email}>
          {pending ? <Spinner label="Buscando" /> : null}
          Rastrear
        </Button>
      </form>
      {result ? (
        <section className="mt-6 space-y-5 rounded-xl border bg-card p-5" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Pedido {result.code}</h2>
            <OrderStatusBadge status={result.status} />
          </div>
          <OrderProgress status={result.status} />
          {result.tracking_number ? (
            <p className="flex items-center gap-2 rounded-lg bg-secondary/60 px-4 py-3 text-sm">
              <Truck className="size-5 text-primary" aria-hidden="true" />
              {result.carrier ?? "Transportadora"} · guía {result.tracking_number}
              {result.tracking_url ? (
                <a
                  href={result.tracking_url}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto font-medium text-primary underline"
                >
                  Ver en la transportadora
                </a>
              ) : null}
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            {result.item_count} {result.item_count === 1 ? "producto" : "productos"} · entrega en{" "}
            {result.city_name}
          </p>
          <OrderEvents events={result.events} />
        </section>
      ) : null}
    </div>
  );
}
