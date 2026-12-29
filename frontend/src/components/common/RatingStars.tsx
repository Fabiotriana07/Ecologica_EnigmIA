import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

export function RatingStars({
  value,
  count,
  size = "sm",
  className,
}: {
  value: number;
  count?: number;
  size?: "sm" | "md";
  className?: string;
}) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span
      className={cn("inline-flex items-center gap-1", className)}
      role="img"
      aria-label={count === 0 ? "Sin reseñas todavía" : `${value.toFixed(1)} de 5 estrellas`}
    >
      <span className="flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={cn(
              size === "sm" ? "size-3.5" : "size-5",
              i <= rounded ? "fill-highlight text-highlight" : "text-border",
            )}
          />
        ))}
      </span>
      {count !== undefined ? (
        <span className="text-xs text-muted-foreground" aria-hidden="true">
          {count ? `${value.toFixed(1)} (${count})` : "Sin reseñas"}
        </span>
      ) : null}
    </span>
  );
}
