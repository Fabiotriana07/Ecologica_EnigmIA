import { AlertCircle, Check, RotateCcw } from "lucide-react";
import { Fragment, useLayoutEffect, useRef } from "react";

import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import type { ThreadMessage } from "@/features/chat/useThread";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Hoy";
  if (d.toDateString() === yesterday.toDateString()) return "Ayer";
  return formatDate(d, { year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

export function MessageList({
  messages,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  onRetry,
  showAuthors = false,
}: {
  messages: ThreadMessage[];
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onRetry: (message: ThreadMessage) => void;
  /** En el panel: muestra quién del equipo o qué cliente escribió. */
  showAuthors?: boolean;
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
          return (
            <Fragment key={m.localId ?? m.id}>
              {separator}
              <li className={cn("flex", m.is_mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "flex max-w-[85%] flex-col sm:max-w-[70%]",
                    m.is_mine ? "items-end" : "items-start",
                  )}
                >
                  {!m.is_mine || showAuthors ? (
                    <span className="mb-0.5 px-1 text-[11px] font-medium text-muted-foreground">
                      {m.author_name}
                    </span>
                  ) : null}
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
