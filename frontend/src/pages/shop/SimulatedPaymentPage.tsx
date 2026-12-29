import { FlaskConical } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";

import { FormError } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";

/** Pasarela de pruebas: solo existe con PAYMENT_PROVIDER=simulated (nunca en producción). */
export default function SimulatedPaymentPage() {
  const [params] = useSearchParams();
  const reference = params.get("reference") ?? "";
  const amount = Number(params.get("amount") ?? 0);
  const order = params.get("order") ?? "";
  const [pending, setPending] = useState<"approved" | "declined" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function finish(outcome: "approved" | "declined") {
    setPending(outcome);
    setError(null);
    try {
      const res = await api<{ transaction_id: string; redirect_url: string }>(
        `/payments/simulated/${encodeURIComponent(reference)}`,
        { method: "POST", body: { outcome } },
      );
      const url = new URL(res.redirect_url);
      window.location.assign(url.pathname + url.search);
    } catch (err) {
      setError(errorMessage(err));
      setPending(null);
    }
  }

  return (
    <div className="container-page flex justify-center py-10 md:py-16">
      <title>Pago de prueba · Ecológica</title>
      <div className="w-full max-w-md overflow-hidden rounded-xl border bg-card shadow-(--shadow-card)">
        <div className="flex items-center gap-2 bg-highlight/20 px-5 py-3 text-sm font-medium text-highlight-foreground">
          <FlaskConical className="size-4" aria-hidden="true" /> Pasarela de prueba: no se cobra
          nada
        </div>
        <div className="p-6">
          <h1 className="text-xl font-bold">Pagar pedido {order}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Referencia {reference}</p>
          <p className="mt-6 text-sm text-muted-foreground">Total</p>
          <p className="text-3xl font-bold tabular">{formatPrice(amount)}</p>
          <p className="mt-4 text-sm text-muted-foreground">
            Así se verá el regreso desde Wompi. Elige el resultado que quieres probar.
          </p>
          <FormError message={error} className="mt-4" />
          <div className="mt-6 grid gap-2">
            <Button size="lg" disabled={pending !== null} onClick={() => void finish("approved")}>
              {pending === "approved" ? <Spinner label="Procesando" /> : null}
              Aprobar pago
            </Button>
            <Button
              size="lg"
              variant="outline"
              disabled={pending !== null}
              onClick={() => void finish("declined")}
            >
              {pending === "declined" ? <Spinner label="Procesando" /> : null}
              Rechazar pago
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
