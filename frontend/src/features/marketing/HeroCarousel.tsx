import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Banner } from "@/types";

const INTERVAL_MS = 6000;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Enlace interno con el router; externo (https) en otra pestaña. */
function BannerLink({
  href,
  className,
  children,
  label,
  tabIndex,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  label?: string;
  tabIndex?: number;
}) {
  if (href.startsWith("/")) {
    return (
      <Link to={href} className={className} aria-label={label} tabIndex={tabIndex}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      aria-label={label}
      tabIndex={tabIndex}
    >
      {children}
    </a>
  );
}

function Slide({
  banner,
  index,
  total,
  active,
}: {
  banner: Banner;
  index: number;
  total: number;
  active: boolean;
}) {
  const image = (
    <img
      src={banner.image.lg}
      srcSet={`${banner.image.md} 960w, ${banner.image.lg} 1920w`}
      sizes="(min-width: 1280px) 1216px, 100vw"
      width={banner.image.width}
      height={banner.image.height}
      alt={banner.show_text ? "" : banner.title}
      loading={index === 0 ? "eager" : "lazy"}
      fetchPriority={index === 0 ? "high" : "auto"}
      decoding="async"
      className="absolute inset-0 size-full object-cover object-[72%_center]"
    />
  );
  return (
    <div
      role="group"
      aria-roledescription="diapositiva"
      aria-label={`${index + 1} de ${total}: ${banner.title}`}
      aria-hidden={!active}
      inert={!active}
      className="relative aspect-[4/3] w-full shrink-0 snap-start overflow-hidden sm:aspect-[21/9] lg:aspect-[3/1]"
    >
      {banner.show_text ? (
        <>
          {image}
          <div
            className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/60 to-black/25 sm:from-black/70 sm:via-black/25 sm:to-transparent"
            aria-hidden="true"
          />
          <div className="relative flex h-full max-w-[34rem] flex-col justify-center gap-2.5 px-6 pt-6 pb-14 text-white sm:gap-3 sm:px-10 sm:py-8 lg:px-14">
            <h2 className="text-2xl leading-tight font-bold text-balance text-white sm:text-4xl lg:text-5xl">
              {banner.title}
            </h2>
            {banner.subtitle ? (
              <p className="line-clamp-3 max-w-md text-sm text-pretty text-white/90 sm:text-lg">
                {banner.subtitle}
              </p>
            ) : null}
            {banner.cta_label && banner.link_url ? (
              <Button
                asChild
                size="lg"
                className="mt-2 w-fit bg-white text-foreground hover:bg-white/90"
              >
                <BannerLink href={banner.link_url}>
                  {banner.cta_label} <ArrowRight aria-hidden="true" />
                </BannerLink>
              </Button>
            ) : null}
          </div>
        </>
      ) : banner.link_url ? (
        <BannerLink href={banner.link_url} className="block size-full" label={banner.title}>
          {image}
        </BannerLink>
      ) : (
        image
      )}
    </div>
  );
}

/**
 * Carrusel del inicio. Pasa solo cada 6 s, se detiene al pasar el mouse, al enfocar algo dentro o
 * con el botón de pausa, y no se mueve solo si la persona pidió reducir el movimiento.
 */
export function HeroCarousel({ banners }: { banners: Banner[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [hovering, setHovering] = useState(false);
  const total = banners.length;

  const goTo = useCallback(
    (next: number) => {
      const el = track.current;
      if (!el || !total) return;
      const target = (next + total) % total;
      el.scrollTo({
        left: target * el.clientWidth,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
      setIndex(target);
    },
    [total],
  );

  // Sigue el desplazamiento hecho con el dedo o el trackpad.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth));
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (paused || hovering || total < 2) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") goTo(index + 1);
    }, INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [paused, hovering, total, index, goTo]);

  if (!total) return null;

  return (
    <section
      aria-roledescription="carrusel"
      aria-label="Promociones"
      className="relative overflow-hidden rounded-xl bg-muted"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHovering(false);
      }}
    >
      <div
        ref={track}
        className="scrollbar-none flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
      >
        {banners.map((banner, i) => (
          <Slide key={banner.id} banner={banner} index={i} total={total} active={i === index} />
        ))}
      </div>

      {total > 1 ? (
        <>
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            aria-label="Promoción anterior"
            className="absolute top-1/2 left-3 hidden size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-foreground shadow-md transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none sm:flex"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            aria-label="Promoción siguiente"
            className="absolute top-1/2 right-3 hidden size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-foreground shadow-md transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none sm:flex"
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
          <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-2">
            <div className="flex items-center gap-1 rounded-full bg-black/45 px-2 py-1.5 backdrop-blur-sm">
              {banners.map((banner, i) => (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Ver promoción ${i + 1}: ${banner.title}`}
                  aria-current={i === index}
                  className="flex size-6 cursor-pointer items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                >
                  <span
                    className={cn(
                      "block h-2 rounded-full bg-white transition-[width,opacity]",
                      i === index ? "w-5 opacity-100" : "w-2 opacity-60",
                    )}
                  />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? "Reanudar el carrusel" : "Pausar el carrusel"}
                className="ml-1 flex size-6 cursor-pointer items-center justify-center rounded-full text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                {paused ? (
                  <Play className="size-3.5" aria-hidden="true" />
                ) : (
                  <Pause className="size-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
