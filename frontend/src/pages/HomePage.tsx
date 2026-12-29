import {
  ArrowRight,
  BadgeCheck,
  CreditCard,
  Leaf,
  Recycle,
  Search,
  ShieldCheck,
  Tag,
  Truck,
} from "lucide-react";
import { Link } from "react-router";

import { CategoryIcon } from "@/components/common/CategoryIcon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useImpact, useProducts } from "@/features/products/api";
import { useCategories } from "@/features/catalog/api";
import { useBanners } from "@/features/marketing/api";
import { HeroCarousel } from "@/features/marketing/HeroCarousel";
import { ProductCarousel } from "@/features/products/components/ProductCarousel";
import { EMPTY_FILTERS } from "@/features/search/filters";
import { formatNumber, formatPrice } from "@/lib/format";
import { productPath } from "@/lib/paths";
import type { ProductCardData } from "@/types";

const POPULAR = [
  { slug: "televisores", label: "Televisores" },
  { slug: "lavadoras", label: "Lavadoras" },
  { slug: "neveras", label: "Neveras" },
  { slug: "estufas", label: "Estufas" },
  { slug: "computadores", label: "Computadores" },
  { slug: "aires-acondicionados", label: "Aires" },
];

const TRUST = [
  {
    icon: BadgeCheck,
    title: "Revisados",
    text: "Cada aparato pasa por nuestro taller antes de salir.",
  },
  {
    icon: ShieldCheck,
    title: "Con garantía",
    text: "Garantía en todos los productos que vendemos.",
  },
  { icon: CreditCard, title: "Pago seguro", text: "Tarjeta, PSE o Nequi con la pasarela Wompi." },
  { icon: Truck, title: "Envío a domicilio", text: "Te lo llevamos a la puerta de tu casa." },
];

const STEPS = [
  {
    icon: Search,
    title: "Elige",
    text: "Compara estado, ficha técnica, garantía y opiniones de otros compradores.",
  },
  {
    icon: CreditCard,
    title: "Paga seguro",
    text: "Con tarjeta, PSE o Nequi en la pasarela de Wompi. Sin sorpresas.",
  },
  {
    icon: Truck,
    title: "Recíbelo en casa",
    text: "Sigue tu pedido en línea hasta que llegue. Si algo falla, te respondemos.",
  },
];

function HeroCollage({ items }: { items: ProductCardData[] | undefined }) {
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
          to={productPath(item)}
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
      value: data ? formatNumber(data.products_available) : "—",
      label: "productos disponibles hoy",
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
            <Leaf className="size-4" aria-hidden="true" /> Nuestro impacto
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
      <p className="relative mt-6 text-xs text-white/80">
        * Estimado según el peso promedio de cada tipo de aparato.
      </p>
    </section>
  );
}

function FallbackHero({ items }: { items: ProductCardData[] | undefined }) {
  return (
    <section className="grid items-center gap-10 rounded-xl border bg-card px-6 py-10 sm:px-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary">
          <Leaf className="size-4" aria-hidden="true" /> Nuevos y reacondicionados con garantía
        </p>
        <p className="mt-4 font-display text-4xl font-bold sm:text-5xl">
          Electrodomésticos que funcionan, a precios que sí
        </p>
        <p className="mt-5 max-w-xl text-lg text-pretty text-muted-foreground">
          Televisores, lavadoras, neveras y más, revisados por nuestro equipo. Paga en línea y te lo
          llevamos a tu casa.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {POPULAR.map((p) => (
            <Link
              key={p.slug}
              to={`/categoria/${p.slug}`}
              className="rounded-full border bg-background px-3 py-1.5 text-sm font-medium transition-colors hover:border-primary/40 hover:text-primary"
            >
              {p.label}
            </Link>
          ))}
        </div>
      </div>
      <HeroCollage items={items} />
    </section>
  );
}

export default function HomePage() {
  const banners = useBanners();
  const offers = useProducts({
    ...EMPTY_FILTERS,
    on_sale: true,
    in_stock: true,
    sort: "discount",
    page_size: 12,
  });
  const featured = useProducts({ ...EMPTY_FILTERS, featured: true, in_stock: true, page_size: 12 });
  const popular = useProducts({ ...EMPTY_FILTERS, in_stock: true, sort: "popular", page_size: 12 });
  const recent = useProducts({ ...EMPTY_FILTERS, in_stock: true, page_size: 12 });
  const { data: tree, isPending: categoriesPending } = useCategories();

  return (
    <div>
      <title>Ecológica · Tienda de electrodomésticos con garantía</title>
      <h1 className="sr-only">
        Ecológica: tienda en línea de electrodomésticos con garantía y envío a domicilio
      </h1>

      <div className="container-page pt-4 pb-8 md:pt-6">
        {banners.isPending ? (
          <Skeleton className="aspect-[4/3] rounded-xl sm:aspect-[21/9] lg:aspect-[3/1]" />
        ) : banners.data?.length ? (
          <HeroCarousel banners={banners.data} />
        ) : (
          <FallbackHero items={featured.data?.items ?? recent.data?.items} />
        )}
      </div>

      <section className="container-page pb-10" aria-labelledby="cat-heading">
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 id="cat-heading" className="text-2xl font-bold md:text-3xl">
            Compra por categoría
          </h2>
          <Link to="/explorar" className="text-sm font-semibold text-primary hover:underline">
            Ver todo
          </Link>
        </div>
        <ul className="-mx-4 scrollbar-none flex gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-6 md:px-0 lg:grid-cols-11">
          {categoriesPending
            ? Array.from({ length: 11 }).map((_, i) => (
                <li key={i} className="w-24 shrink-0 md:w-auto">
                  <Skeleton className="h-28 rounded-xl" />
                </li>
              ))
            : tree?.map((g) => (
                <li key={g.id} className="w-24 shrink-0 md:w-auto">
                  <Link
                    to={`/categoria/${g.slug}`}
                    className="group flex h-full flex-col items-center gap-2.5 rounded-xl px-1 py-2 text-center"
                  >
                    <span className="flex size-[4.5rem] items-center justify-center rounded-full border bg-card text-primary shadow-xs transition-[background-color,color,transform] duration-200 ease-(--ease-out-soft) group-hover:-translate-y-0.5 group-hover:bg-primary group-hover:text-primary-foreground">
                      <CategoryIcon
                        icon={g.icon}
                        className="size-8"
                        strokeWidth={1.5}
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

      <section className="container-page pb-12" aria-label="Por qué comprar aquí">
        <ul className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4 lg:p-5">
          {TRUST.map((t) => (
            <li key={t.title} className="flex gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
                <t.icon className="size-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-semibold">{t.title}</span>
                <span className="block text-sm text-muted-foreground">{t.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <ProductCarousel
        title="Ofertas imperdibles"
        subtitle="Los mayores descuentos de la tienda, mientras haya unidades."
        href="/ofertas"
        hrefLabel="Ver todas"
        items={offers.data?.items}
        loading={offers.isPending}
        accent
        icon={<Tag className="size-6" aria-hidden="true" />}
      />
      <ProductCarousel
        title="Destacados"
        subtitle="Lo que más recomendamos esta semana."
        href="/explorar?featured=true"
        items={featured.data?.items}
        loading={featured.isPending}
      />
      <ProductCarousel
        title="Los más vendidos"
        href="/explorar?sort=popular"
        items={popular.data?.items}
        loading={popular.isPending}
      />
      <ProductCarousel
        title="Recién llegados"
        subtitle="Lo último que entró a la tienda."
        href="/explorar"
        items={recent.data?.items}
        loading={recent.isPending}
      />

      <section className="container-page pb-16" aria-labelledby="how-heading">
        <h2 id="how-heading" className="text-center text-2xl font-bold md:text-3xl">
          Comprar es así de fácil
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
            <h2 className="text-2xl font-bold md:text-3xl">¿Ya hiciste un pedido?</h2>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Mira en qué va con el código que te enviamos por correo, aunque no hayas iniciado
              sesión.
            </p>
          </div>
          <Button asChild size="xl" className="shrink-0">
            <Link to="/rastrear">
              Rastrear pedido <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
