import { Minus, Plus } from "lucide-react";

import { cn } from "@/lib/utils";

export function QuantityStepper({
  value,
  max,
  onChange,
  label = "Cantidad",
  size = "md",
  className,
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const button = cn(
    "flex cursor-pointer items-center justify-center text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40",
    size === "sm" ? "size-8" : "size-11",
  );
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex items-center overflow-hidden rounded-md border bg-card",
        className,
      )}
    >
      <button
        type="button"
        className={button}
        onClick={() => onChange(value - 1)}
        disabled={value <= 1}
        aria-label="Quitar una unidad"
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <output
        aria-live="polite"
        className={cn(
          "text-center font-semibold tabular",
          size === "sm" ? "w-8 text-sm" : "w-10 text-base",
        )}
      >
        {value}
      </output>
      <button
        type="button"
        className={button}
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label="Agregar una unidad"
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
