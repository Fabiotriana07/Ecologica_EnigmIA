import { AlertCircle, Check, Clock, Flag, HandCoins, Info, RotateCcw } from "lucide-react";
import { Fragment, useLayoutEffect, useRef } from "react";

import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import type { ThreadMessage } from "@/features/chat/useThread";
import { formatDate, formatPrice, formatRelative, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Offer } from "@/types";

const OFFER_STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "Pendiente", tone: "bg-highlight/20 text-highlight-foreground" },
  accepted: { label: "Aceptada", tone: "bg-cond-like-new-bg text-cond-like-new-fg" },
  rejected: { label: "Rechazada", tone: "bg-destructive/10 text-destructive" },
  withdrawn: { label: "Retirada", tone: "bg-muted text-muted-foreground" },
  expired: { label: "Vencida", tone: "bg-muted text-muted-foreground" },
};

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Hoy";
  if (d.toDateString() === yesterday.toDateString()) return "Ayer";
  return formatDate(d, { year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function OfferCard({
  offer,
  note,
  mine,
  role,
  onAction,
  busy,
}: {
  offer: Offer;
  note: string;
  mine: boolean;
  role: "buyer" | "seller";
  onAction: (offerId: number, action: "accept" | "reject" | "withdraw") => void;
  busy: boolean;
}) {
  const status = OFFER_STATUS[offer.status] ?? OFFER_STATUS.pending;
  const pending = offer.status === "pending";
  const extra = note.includes(":") ? note.slice(note.indexOf(":") + 1).trim() : "";
  return (
    <div
      className={cn(
        "w-72 max-w-full overflow-hidden rounded-2xl border bg-card shadow-(--shadow-card)",
        mine ? "rounded-br-md" : "rounded-bl-md",
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b bg-muted/50 px-4 py-2.5">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <HandCoins className="size-4 text-primary" aria-hidden="true" />
          {mine ? "Tu oferta" : "Oferta recibida"}
        </span>
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", status.tone)}>
          {status.label}
        </span>
      </div>
      <div className="px-4 py-3">
        <p className="text-2xl font-bold tabular">{formatPrice(offer.amount)}</p>
        {extra ? <p className="mt-1 text-sm text-muted-foreground">«{extra}»</p> : null}
        {pending ? (
          <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="size-3.5" aria-hidden="true" /> Vence{" "}
            {formatRelative(offer.expires_at)}
          </p>
        ) : null}
        {pending && role === "seller" ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onAction(offer.id, "reject")}
            >
              Rechazar
            </Button>
            <Button size="sm" disabled={busy} onClick={() => onAction(offer.id, "accept")}>
              Aceptar
            </Button>
          </div>
        ) : null}
        {pending && role === "buyer" ? (
          <Button
            size="sm"
            variant="ghost"
            className="mt-2 -ml-2 text-muted-foreground"
            disabled={busy}
            onClick={() => onAction(offer.id, "withdraw")}
          >
            Retirar oferta
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function MessageList({
  messages,
  role,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  onRetry,
  onOfferAction,
  offerBusy,
  onReport,
}: {
  messages: ThreadMessage[];
  role: "buyer" | "seller";
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onRetry: (message: ThreadMessage) => void;
  onOfferAction: (offerId: number, action: "accept" | "reject" | "withdraw") => void;
  offerBusy: boolean;
  onReport?: (messageId: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const lastKey = messages.at(-1)?.localId ?? messages.at(-1)?.id;
  const stickToBottom = useRef(true);

  // Baja al último mensaje cuando llega uno nuevo (si la persona ya estaba abajo).
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [lastKey]);

  const days = messages.map((m) => dayLabel(m.created_at));
  return (
    <div
      ref={scroller}
      onScroll={(e) => {
        const el = e.currentTarget;
        stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      }}
      className="flex-1 overflow-y-auto px-3 py-4 sm:px-5"
    >
      {hasOlder ? (
        <div className="mb-4 flex justify-center">
          <Button variant="ghost" size="sm" onClick={onLoadOlder} disabled={loadingOlder}>
            {loadingOlder ? <Spinner className="[&_svg]:size-4" /> : null}
            Ver mensajes anteriores
          </Button>
        </div>
      ) : null}
      <ol className="space-y-2" aria-live="polite" aria-relevant="additions">
        {messages.map((m, index) => {
          const day = days[index];
          const separator =
            index === 0 || day !== days[index - 1] ? (
              <li className="flex justify-center py-2" aria-hidden="true">
                <span className="rounded-full bg-muted px-3 py-0.5 text-xs font-medium text-muted-foreground">
                  {day}
                </span>
              </li>
            ) : null;
          const key = m.localId ?? m.id;

          if (m.kind === "system") {
            return (
              <Fragment key={key}>
                {separator}
                <li className="flex justify-center px-6 py-1">
                  <p className="flex max-w-md items-start gap-2 rounded-xl bg-secondary/70 px-3.5 py-2 text-center text-xs leading-relaxed text-secondary-foreground">
                    <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    {m.body}
                  </p>
                </li>
              </Fragment>
            );
          }
          return (
            <Fragment key={key}>
              {separator}
              <li className={cn("group flex", m.is_mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "flex max-w-[85%] flex-col sm:max-w-[70%]",
                    m.is_mine ? "items-end" : "items-start",
                  )}
                >
                  {m.kind === "offer" && m.offer ? (
                    <OfferCard
                      offer={m.offer}
                      note={m.body}
                      mine={m.is_mine}
                      role={role}
                      onAction={onOfferAction}
                      busy={offerBusy}
                    />
                  ) : (
                    <p
                      className={cn(
                        "rounded-2xl px-3.5 py-2 text-[15px] leading-snug break-words whitespace-pre-line",
                        m.is_mine
                          ? "rounded-br-md bg-primary text-primary-foreground"
                          : "rounded-bl-md bg-card text-foreground shadow-(--shadow-card) ring-1 ring-border",
                        m.local === "sending" && "opacity-70",
                      )}
                    >
                      {m.body}
                    </p>
                  )}
                  <span className="mt-1 flex items-center gap-1 px-1 text-[11px] text-muted-foreground">
                    {m.local === "failed" ? (
                      <button
                        type="button"
                        onClick={() => onRetry(m)}
                        className="inline-flex cursor-pointer items-center gap-1 font-medium text-destructive hover:underline"
                      >
                        <AlertCircle className="size-3.5" aria-hidden="true" /> No se envió ·
                        <RotateCcw className="size-3" aria-hidden="true" /> Reintentar
                      </button>
                    ) : m.local === "sending" ? (
                      "Enviando…"
                    ) : (
                      <>
                        {formatTime(m.created_at)}
                        {m.is_mine ? <Check className="size-3" aria-label="Enviado" /> : null}
                        {!m.is_mine && m.kind === "text" && m.id && onReport ? (
                          <button
                            type="button"
                            onClick={() => onReport(m.id)}
                            aria-label="Reportar este mensaje"
                            title="Reportar este mensaje"
                            className="ml-1 inline-flex cursor-pointer items-center rounded p-0.5 group-hover:opacity-100 hover:bg-muted hover:text-destructive focus-visible:opacity-100 [@media(hover:hover)]:opacity-0"
                          >
                            <Flag className="size-3" aria-hidden="true" />
                          </button>
                        ) : null}
                      </>
                    )}
                  </span>
                </div>
              </li>
            </Fragment>
          );
        })}
      </ol>
    </div>
  );
}
