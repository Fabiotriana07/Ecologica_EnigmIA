import { SendHorizontal } from "lucide-react";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { QUICK_QUESTIONS } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function QuickReplies({
  onPick,
  className,
}: {
  onPick: (text: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)} aria-label="Respuestas rápidas">
      {QUICK_QUESTIONS.map((text) => (
        <button
          key={text}
          type="button"
          onClick={() => onPick(text)}
          className="cursor-pointer rounded-full border bg-card px-3 py-1.5 text-sm transition-colors hover:border-primary/40 hover:text-primary"
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function Composer({
  onSend,
  disabled,
  disabledReason,
  showQuickReplies,
}: {
  onSend: (text: string) => void;
  disabled?: boolean;
  disabledReason?: string;
  showQuickReplies?: boolean;
}) {
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);

  function resize() {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  function submit(e?: FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body || disabled) return;
    onSend(body.slice(0, 2000));
    setText("");
    requestAnimationFrame(resize);
    area.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  if (disabled) {
    return (
      <div className="border-t bg-muted/60 px-4 py-3 text-center text-sm text-muted-foreground">
        {disabledReason ?? "No se pueden enviar mensajes en esta conversación."}
      </div>
    );
  }

  return (
    <div className="border-t bg-card px-3 py-3 sm:px-4">
      {showQuickReplies ? <QuickReplies className="mb-3" onPick={(t) => onSend(t)} /> : null}
      <form onSubmit={submit} className="flex items-end gap-2">
        <label htmlFor="composer" className="sr-only">
          Escribe un mensaje
        </label>
        <textarea
          id="composer"
          ref={area}
          rows={1}
          value={text}
          maxLength={2000}
          onChange={(e) => {
            setText(e.target.value);
            resize();
          }}
          onKeyDown={onKeyDown}
          placeholder="Escribe un mensaje…"
          className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl border border-input bg-background px-4 py-2.5 text-base leading-snug outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Enviar"
          className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-[background-color,opacity,transform] hover:bg-primary-hover active:scale-95 disabled:cursor-default disabled:opacity-40"
        >
          <SendHorizontal className="size-5" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
