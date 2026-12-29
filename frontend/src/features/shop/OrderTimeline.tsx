import { CircleX, CreditCard, Home, Package, Truck, type LucideIcon } from "lucide-react";

import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OrderEvent, OrderStatus } from "@/types";

const STEPS: { key: OrderStatus; label: string; icon: LucideIcon }[] = [
  { key: "paid", label: "Pagado", icon: CreditCard },
  { key: "preparing", label: "Alistando", icon: Package },
  { key: "shipped", label: "En camino", icon: Truck },
  { key: "delivered", label: "Entregado", icon: Home },
];
const ORDER: OrderStatus[] = ["pending_payment", "paid", "preparing", "shipped", "delivered"];

/** Barra de progreso del pedido (pagado → alistando → en camino → entregado). */
export function OrderProgress({ status }: { status: OrderStatus }) {
  if (status === "cancelled") {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3 text-sm font-medium">
        <CircleX className="size-5 text-muted-foreground" aria-hidden="true" /> Pedido cancelado
      </p>
    );
  }
  const current = ORDER.indexOf(status);
  return (
    <ol className="grid grid-cols-4 gap-1" aria-label="Estado del pedido">
      {STEPS.map((step, index) => {
        const reached = current >= index + 1;
        const isCurrent = current === index + 1;
        return (
          <li key={step.key} className="flex flex-col items-center gap-1.5 text-center">
            <div className="flex w-full items-center">
              <span
                className={cn(
                  "h-1 flex-1 rounded-full",
                  index === 0 ? "invisible" : reached ? "bg-primary" : "bg-border",
                )}
              />
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full border-2",
                  reached
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground",
                  isCurrent && "ring-4 ring-primary/20",
                )}
              >
                <step.icon className="size-4" aria-hidden="true" />
              </span>
              <span
                className={cn(
                  "h-1 flex-1 rounded-full",
                  index === STEPS.length - 1
                    ? "invisible"
                    : current > index + 1
                      ? "bg-primary"
                      : "bg-border",
                )}
              />
            </div>
            <span
              className={cn("text-xs", reached ? "font-semibold" : "text-muted-foreground")}
              aria-current={isCurrent ? "step" : undefined}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Historial del pedido, del más reciente al más antiguo. */
export function OrderEvents({ events }: { events: OrderEvent[] }) {
  const sorted = [...events].reverse();
  return (
    <ol className="relative space-y-4 border-l-2 border-border pl-5">
      {sorted.map((event, index) => (
        <li key={event.id} className="relative">
          <span
            className={cn(
              "absolute top-1 -left-[27px] size-3 rounded-full border-2 border-card",
              index === 0 ? "bg-primary" : "bg-border",
            )}
            aria-hidden="true"
          />
          <p className="text-sm">{event.message}</p>
          <p className="text-xs text-muted-foreground">
            {formatDate(event.created_at)} · {formatTime(event.created_at)}
          </p>
        </li>
      ))}
    </ol>
  );
}
