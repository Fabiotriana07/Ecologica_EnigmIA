import { useState } from "react";

import { CategoryIcon } from "@/components/common/CategoryIcon";
import { cn } from "@/lib/utils";

/** Foto 4:3 con fondo neutro y, si falta o falla, el ícono de la categoría. */
export function ProductPhoto({
  cover,
  alt,
  icon,
  sizes = "(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw",
  className,
  imgClassName,
  priority = false,
}: {
  cover: { sm: string; md: string } | null | undefined;
  alt: string;
  icon?: string | null;
  sizes?: string;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = cover && !failed;

  return (
    <div className={cn("relative aspect-[4/3] overflow-hidden bg-muted", className)}>
      {showImage ? (
        <img
          src={cover.md}
          srcSet={`${cover.sm} 400w, ${cover.md} 800w`}
          sizes={sizes}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
          className={cn("size-full object-cover", imgClassName)}
        />
      ) : (
        <div className="flex size-full items-center justify-center text-muted-foreground/50">
          <CategoryIcon icon={icon} className="size-12" strokeWidth={1.25} aria-hidden="true" />
          <span className="sr-only">{alt}</span>
        </div>
      )}
    </div>
  );
}
