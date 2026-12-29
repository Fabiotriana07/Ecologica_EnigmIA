import { CircleCheck, CircleX, Clock, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";

import { ErrorState, FullPageSpinner, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { goToCheckout, syncPayment, useOrder, usePayOrder } from "@/features/shop/api";
import { errorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { orderPath } from "@/lib/paths";

export default function PaymentResultPage() {
  const { code = "" } = useParams();
  const [params] = useSearchParams();
  const transactionId = params.get("id");
  const [synced, setSynced] = useState(!transactionId);
  const [waitedLong, setWaitedLong] = useState(false);
  const started = useRef(false);
  const pay = usePayOrder();

  // Al volver de la pasarela, el backend consulta la transacción (el webhook es la fuente final).
  useEffect(() => {
    if (!transactionId || started.current) return;
    started.current = true;
    syncPayment(code, transactionId)
      .catch(() => undefined)
      .finally(() => setSynced(true));
  }, [code, transactionId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setWaitedLong(true), 30_000);
    return () => window.clearTimeout(timer);
  }, []);

  const order = useOrder(synced ? code : undefined, {
    poll: (data) => {
      const last = data?.payments.at(-1);
      return data?.status === "pending_payment" && last?.status === "pending" ? 3000 : false;
    },
  });

  if (!synced || order.isPending) return <FullPageSpinner />;
  if (order.isError) {
    return (
      <div className="container-page py-12">
        <ErrorState onRetry={() => order.refetch()} />
      </div>
    );
  }

  const data = order.data;
  const last = data.payments.at(-1);
  const paid = !["pending_payment", "cancelled"].includes(data.status);
  const failed = data.status === "pending_payment" && last && last.status !== "pending";

  async function retry() {
    try {
      goToCheckout(await pay.mutateAsync(data.code));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="container-page flex justify-center py-10 md:py-16">
      <title>{`Pago del pedido ${data.code} · Ecológica`}</title>
      <div className="w-full max-w-lg rounded-xl border bg-card p-6 text-center shadow-(--shadow-card) md:p-8">
        {paid ? (
          <>
            <CircleCheck className="mx-auto size-14 text-success" aria-hidden="true" />
            <h1 className="mt-4 text-2xl font-bold">¡Pago aprobado!</h1>
            <p className="mt-2 text-muted-foreground">
              Tu pedido <strong className="text-foreground">{data.code}</strong> por{" "}
              <strong className="text-foreground tabular">{formatPrice(data.total)}</strong> está
              confirmado. Te enviamos el detalle a tu correo.
            </p>
          </>
        ) : failed ? (
          <>
            <CircleX className="mx-auto size-14 text-destructive" aria-hidden="true" />
            <h1 className="mt-4 text-2xl font-bold">Tu pago no se completó</h1>
            <p className="mt-2 text-muted-foreground">
              No se hizo ningún cobro. Puedes intentarlo de nuevo con el mismo u otro medio de pago
              antes de que venza el pedido.
            </p>
          </>
        ) : data.status === "cancelled" ? (
          <>
            <CircleX className="mx-auto size-14 text-muted-foreground" aria-hidden="true" />
            <h1 className="mt-4 text-2xl font-bold">Este pedido se canceló</h1>
            <p className="mt-2 text-muted-foreground">{data.cancel_reason}</p>
          </>
        ) : (
          <>
            <Clock className="mx-auto size-14 text-primary" aria-hidden="true" />
            <h1 className="mt-4 text-2xl font-bold">Estamos confirmando tu pago</h1>
            <p className="mt-2 flex items-center justify-center gap-2 text-muted-foreground">
              <Spinner className="[&_svg]:size-4" /> Esto toma unos segundos…
            </p>
            {waitedLong ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Algunos medios, como PSE, pueden tardar unos minutos. Te avisamos por correo y en
                tus notificaciones apenas se confirme.
              </p>
            ) : null}
          </>
        )}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {failed && data.can_pay ? (
            <Button size="lg" onClick={() => void retry()} disabled={pay.isPending}>
              {pay.isPending ? (
                <Spinner label="Abriendo pasarela" />
              ) : (
                <RotateCcw aria-hidden="true" />
              )}
              Intentar de nuevo
            </Button>
          ) : null}
          <Button asChild size="lg" variant={paid ? "default" : "outline"}>
            <Link to={orderPath(data.code)}>Ver mi pedido</Link>
          </Button>
          {paid ? (
            <Button asChild size="lg" variant="ghost">
              <Link to="/explorar">Seguir comprando</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
