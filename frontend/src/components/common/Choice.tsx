import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface CardOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  icon?: ReactNode;
}

/** Grupo de tarjetas de selección única (radio) accesible. */
export function ChoiceCards<T extends string>({
  name,
  value,
  onChange,
  options,
  columns = 2,
  invalid,
  describedBy,
  label,
}: {
  name: string;
  value: T | null | undefined;
  onChange: (value: T) => void;
  options: CardOption<T>[];
  columns?: 1 | 2 | 3 | 4;
  invalid?: boolean;
  describedBy?: string;
  label: string;
}) {
  const cols = {
    1: "",
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
  }[columns];
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={cn("grid gap-2.5", cols)}
    >
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <label
            key={opt.value}
            className={cn(
              "relative flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3.5 transition-[border-color,background-color,box-shadow] duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2",
              selected
                ? "border-primary bg-secondary/70 shadow-[inset_0_0_0_1px_var(--primary)]"
                : "hover:border-foreground/25",
              invalid && !selected && "border-destructive/50",
            )}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={selected}
              onChange={() => onChange(opt.value)}
              className="sr-only"
            />
            {opt.icon ? <span className="mt-0.5 shrink-0 text-primary">{opt.icon}</span> : null}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{opt.label}</span>
              {opt.description ? (
                <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                  {opt.description}
                </span>
              ) : null}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                selected ? "border-primary bg-primary text-primary-foreground" : "border-border",
              )}
            >
              {selected ? <Check className="size-3" strokeWidth={3} /> : null}
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** Chips de selección (única o múltiple). Con `allowEmpty`, volver a tocar deselecciona. */
export function ChoiceChips({
  options,
  value,
  onChange,
  multiple = false,
  allowEmpty = true,
  label,
  invalid,
  describedBy,
}: {
  options: { value: string; label: string }[];
  value: string | string[] | null | undefined;
  onChange: (value: string | string[] | null) => void;
  multiple?: boolean;
  allowEmpty?: boolean;
  label: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const selected = new Set(Array.isArray(value) ? value : value ? [value] : []);
  function toggle(v: string) {
    if (multiple) {
      const next = new Set(selected);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      onChange(options.map((o) => o.value).filter((o) => next.has(o)));
    } else if (selected.has(v)) {
      if (allowEmpty) onChange(null);
    } else {
      onChange(v);
    }
  }
  return (
    <div
      role="group"
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className="flex flex-wrap gap-2"
    >
      {options.map((opt) => {
        const on = selected.has(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(opt.value)}
            className={cn(
              "inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-[background-color,border-color,color] duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
              on
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card text-foreground hover:border-foreground/30",
              invalid && !on && "border-destructive/50",
            )}
          >
            {on && multiple ? (
              <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
            ) : null}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
