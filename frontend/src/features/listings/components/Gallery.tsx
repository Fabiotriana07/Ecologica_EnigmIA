import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";

import { CategoryIcon } from "@/components/common/CategoryIcon";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { ListingImage } from "@/types";

function useSwipe(onPrev: () => void, onNext: () => void) {
  const start = useRef<number | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      start.current = e.touches[0]?.clientX ?? null;
    },
    onTouchEnd: (e: TouchEvent) => {
      if (start.current === null) return;
      const dx = (e.changedTouches[0]?.clientX ?? start.current) - start.current;
      if (Math.abs(dx) > 40) (dx > 0 ? onPrev : onNext)();
      start.current = null;
    },
  };
}

function NavButton({
  side,
  onClick,
  label,
  className,
}: {
  side: "left" | "right";
  onClick: () => void;
  label: string;
  className?: string;
}) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "absolute top-1/2 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-foreground shadow-(--shadow-lift) transition-[opacity,transform] hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        side === "left" ? "left-3" : "right-3",
        className,
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
}

export function Gallery({
  images,
  title,
  icon,
}: {
  images: ListingImage[];
  title: string;
  icon?: string;
}) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const count = images.length;
  const prev = useCallback(() => setIndex((i) => (i - 1 + count) % count), [count]);
  const next = useCallback(() => setIndex((i) => (i + 1) % count), [count]);
  const swipe = useSwipe(prev, next);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, prev, next]);

  if (!count) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-muted text-muted-foreground/50">
        <CategoryIcon icon={icon} className="size-20" strokeWidth={1.25} aria-hidden="true" />
      </div>
    );
  }

  const current = images[index] ?? images[0];

  return (
    <div>
      <div className="group relative overflow-hidden rounded-xl bg-muted" {...swipe}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="block w-full cursor-zoom-in focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label="Ver fotos en pantalla completa"
        >
          <img
            key={current.id}
            src={current.lg}
            srcSet={`${current.md} 800w, ${current.lg} 1600w`}
            sizes="(min-width: 1024px) 60vw, 100vw"
            alt={`Foto ${index + 1} de ${count}: ${title}`}
            className="aspect-[4/3] w-full animate-in object-cover duration-200 fade-in"
          />
        </button>
        {count > 1 ? (
          <>
            <NavButton
              side="left"
              onClick={prev}
              label="Foto anterior"
              className="md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
            />
            <NavButton
              side="right"
              onClick={next}
              label="Foto siguiente"
              className="md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
            />
          </>
        ) : null}
        <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
          <Expand className="size-3.5" aria-hidden="true" />
          {index + 1} / {count}
        </span>
      </div>

      {count > 1 ? (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Miniaturas">
          {images.map((img, i) => (
            <li key={img.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Ver foto ${i + 1}`}
                aria-current={i === index}
                className={cn(
                  "block size-16 cursor-pointer overflow-hidden rounded-md border-2 transition-[border-color,opacity] sm:size-20",
                  i === index
                    ? "border-primary"
                    : "border-transparent opacity-70 hover:opacity-100",
                )}
              >
                <img src={img.sm} alt="" className="size-full object-cover" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="max-w-none border-none bg-black/95 p-0 shadow-none data-[state=open]:zoom-in-100 sm:max-w-none"
          style={{ width: "100vw", height: "100dvh", maxWidth: "100vw" }}
        >
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <DialogDescription className="sr-only">
            Foto {index + 1} de {count}. Usa las flechas para moverte.
          </DialogDescription>
          <div className="relative flex size-full items-center justify-center" {...swipe}>
            <img
              key={`lb-${current.id}`}
              src={current.lg}
              alt={`Foto ${index + 1} de ${count}: ${title}`}
              className="max-h-[calc(100dvh-6rem)] max-w-full animate-in object-contain duration-200 fade-in"
            />
            {count > 1 ? (
              <>
                <NavButton side="left" onClick={prev} label="Foto anterior" />
                <NavButton side="right" onClick={next} label="Foto siguiente" />
              </>
            ) : null}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar"
              className="absolute top-4 right-4 flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
            <span className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-3 py-1 text-sm text-white tabular">
              {index + 1} / {count}
            </span>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
