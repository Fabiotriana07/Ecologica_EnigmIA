import { ArrowRight, Camera, Handshake, Leaf, MessageCircle, Recycle } from "lucide-react";
import { Link } from "react-router";

import { CategoryIcon } from "@/components/common/CategoryIcon";
import { SearchBar } from "@/components/layout/SearchBar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useImpact, useListings } from "@/features/browse/api";
import { useCategories } from "@/features/catalog/api";
import { renderFavorite } from "@/features/favorites/favorite-action";
import { ListingGrid } from "@/features/listings/components/ListingGrid";
import { EMPTY_FILTERS } from "@/features/search/filters";
import { formatNumber, formatPrice } from "@/lib/format";
import { listingPath } from "@/lib/paths";
import type { PublicListingCard } from "@/types";

const POPULAR = [
  { slug: "televisores", label: "Televisores" },
  { slug: "lavadoras", label: "Lavadoras" },
  { slug: "neveras", label: "Neveras" },
  { slug: "celulares", label: "Celulares" },
  { slug: "computadores", label: "Computadores" },
  { slug: "aires-acondicionados", label: "Aires" },
];

const STEPS = [
  {
    icon: Camera,
    title: "Publica",
    text: "Sube fotos y completa la ficha en 3 minutos, desde tu celular.",
  },
  {
    icon: MessageCircle,
    title: "Conversa",
    text: "Resuelve dudas y recibe ofertas sin salir de Ecológica.",
  },
  {
    icon: Handshake,
    title: "Concreta",
    text: "Revisa el aparato funcionando, paga al recibirlo y califica.",
  },
];

function HeroCollage({ items }: { items: PublicListingCard[] | undefined }) {
  const photos = (items ?? []).filter((i) => i.cover).slice(0, 3);
  if (!items) {
    return (
      <div className="relative hidden aspect-square lg:block">
        <Skeleton className="absolute top-0 right-0 h-[62%] w-[68%] rounded-2xl" />
        <Skeleton className="absolute bottom-0 left-0 h-[52%] w-[58%] rounded-2xl" />
      </div>
    );
  }
  if (photos.length < 3) return null;
  const positions = [
    "top-0 right-0 w-[64%] rotate-2",
    "bottom-[4%] left-0 w-[54%] -rotate-3",
    "right-[6%] bottom-0 w-[40%] rotate-1",
  ];
  return (
    <div className="relative hidden aspect-square lg:block" aria-hidden="true">
      <div className="absolute inset-[8%] rounded-full bg-secondary" />
      {photos.map((item, i) => (
        <Link
          key={item.id}
          to={listingPath(item)}
          tabIndex={-1}
          className={`absolute overflow-hidden rounded-2xl border-4 border-card bg-card shadow-(--shadow-float) transition-transform duration-300 ease-(--ease-out-soft) hover:z-10 hover:scale-[1.03] ${positions[i]}`}
        >
          <img src={item.cover!.md} alt="" className="aspect-[4/3] w-full object-cover" />
          <span className="absolute bottom-2.5 left-2.5 rounded-full bg-card/95 px-2.5 py-1 text-sm font-bold tabular shadow-xs">
            {item.price ? formatPrice(item.price) : ""}
          </span>
        </Link>
      ))}
    </div>
  );
}

function ImpactBand() {
  const { data } = useImpact();
  const stats = [
    {
      value: data ? formatNumber(data.active_listings) : "—",
      label: "aparatos buscando un nuevo hogar",
    },
    { value: data ? formatNumber(data.items_reused) : "—", label: "aparatos reutilizados" },
    {
      value: data ? `${formatNumber(data.kg_reused)} kg` : "—",
      label: "que no terminaron en la basura*",
    },
  ];
  return (
    <section className="relative overflow-hidden rounded-2xl bg-primary px-6 py-10 text-primary-foreground sm:px-10 md:py-14">
      <Recycle
        className="pointer-events-none absolute -right-10 -bottom-10 size-64 text-white/[0.06]"
        aria-hidden="true"
      />
      <div className="relative grid gap-8 md:grid-cols-[1.1fr_2fr] md:items-center">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-white/80">
            <Leaf className="size-4" aria-hidden="true" /> Impacto de la comunidad
          </p>
          <h2 className="mt-2 text-3xl font-bold text-balance md:text-4xl">
            Cada aparato reutilizado es un residuo menos
          </h2>
        </div>
        <dl className="grid gap-6 sm:grid-cols-3">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="sr-only">{s.label}</dt>
              <dd>
                <span className="block font-display text-4xl font-bold tabular md:text-5xl">
                  {s.value}
                </span>
                <span className="mt-1 block text-sm text-white/80">{s.label}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="relative mt-6 text-xs text-white/60">
        * Estimado según el peso promedio de cada tipo de aparato.
      </p>
    </section>
  );
}

export default function HomePage() {
  const recent = useListings({ ...EMPTY_FILTERS, page_size: 8 });
  const { data: tree, isPending: categoriesPending } = useCategories();

  return (
    <div>
      <title>Ecológica · Electrodomésticos de segunda mano</title>

      <section className="container-page grid items-center gap-10 pt-8 pb-12 md:pt-14 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pt-16 lg:pb-20">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary">
            <Leaf className="size-4" aria-hidden="true" /> Marketplace de segunda mano
          </p>
          <h1 className="mt-4 text-4xl font-bold sm:text-5xl lg:text-6xl">
            Dale una segunda vida a tus electrodomésticos
          </h1>
          <p className="mt-5 max-w-xl text-lg text-pretty text-muted-foreground">
            Compra y vende televisores, lavadoras, neveras y más, cerca de ti. Lo que ya no usas
            puede ser justo lo que alguien necesita.
          </p>
          <SearchBar size="lg" className="mt-8 max-w-xl" />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Populares:</span>
            {POPULAR.map((p) => (
              <Link
                key={p.slug}
                to={`/categoria/${p.slug}`}
                className="rounded-full border bg-card px-3 py-1.5 text-sm font-medium transition-colors hover:border-primary/40 hover:text-primary"
              >
                {p.label}
              </Link>
            ))}
          </div>
        </div>
        <HeroCollage items={recent.data?.items} />
      </section>

      <section className="container-page pb-14" aria-labelledby="cat-heading">
        <div className="mb-5 flex items-end justify-between gap-4">
          <h2 id="cat-heading" className="text-2xl font-bold md:text-3xl">
            Explora por categoría
          </h2>
          <Link
            to="/explorar"
            className="hidden text-sm font-semibold text-primary hover:underline sm:inline"
          >
            Ver todo
          </Link>
        </div>
        <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-11 lg:gap-3">
          {categoriesPending
            ? Array.from({ length: 11 }).map((_, i) => (
                <li key={i}>
                  <Skeleton className="h-28 rounded-xl" />
                </li>
              ))
            : tree?.map((g) => (
                <li key={g.id}>
                  <Link
                    to={`/categoria/${g.slug}`}
                    className="group flex h-full flex-col items-center gap-2.5 rounded-xl border bg-card px-2 py-4 text-center transition-[border-color,box-shadow,transform] duration-200 ease-(--ease-out-soft) hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-(--shadow-lift)"
                  >
                    <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <CategoryIcon
                        icon={g.icon}
                        className="size-6"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="text-xs leading-tight font-semibold text-balance sm:text-[13px]">
                      {g.name}
                    </span>
                  </Link>
                </li>
              ))}
        </ul>
      </section>

      <section className="container-page pb-16" aria-labelledby="recent-heading">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h2 id="recent-heading" className="text-2xl font-bold md:text-3xl">
              Recién publicados
            </h2>
            <p className="mt-1 text-muted-foreground">Lo último que llegó cerca de ti.</p>
          </div>
          <Button asChild variant="outline" className="shrink-0">
            <Link to="/explorar">
              Ver todo <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <ListingGrid
          items={recent.data?.items}
          loading={recent.isPending}
          skeletons={8}
          renderAction={renderFavorite}
        />
      </section>

      <section className="container-page pb-16" aria-labelledby="how-heading">
        <h2 id="how-heading" className="text-center text-2xl font-bold md:text-3xl">
          Así de fácil funciona
        </h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3 md:gap-6">
          {STEPS.map((step, i) => (
            <li key={step.title} className="relative rounded-xl border bg-card p-6">
              <span className="absolute top-5 right-5 font-display text-4xl font-bold text-muted tabular">
                {i + 1}
              </span>
              <span className="flex size-12 items-center justify-center rounded-xl bg-secondary text-primary">
                <step.icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-xl font-bold">{step.title}</h3>
              <p className="mt-1.5 text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="container-page pb-16">
        <ImpactBand />
      </div>

      <section className="container-page pb-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border bg-card p-8 md:flex-row md:items-center md:p-10">
          <div>
            <h2 className="text-2xl font-bold md:text-3xl">
              ¿Tienes un electrodoméstico que ya no usas?
            </h2>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Publicarlo es gratis. Alguien cerca puede estar buscándolo justo ahora.
            </p>
          </div>
          <Button asChild size="xl" className="shrink-0">
            <Link to="/vender">
              Vender ahora <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
