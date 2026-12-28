import { SearchBar } from "@/components/layout/SearchBar";

export default function HomePage() {
  return (
    <div>
      <title>Ecológica · Electrodomésticos de segunda mano</title>
      <section className="container-page pt-10 pb-12 md:pt-20 md:pb-20">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold text-primary">Marketplace de segunda mano</p>
          <h1 className="mt-3 text-4xl font-bold sm:text-5xl md:text-6xl">
            Dale una segunda vida a tus electrodomésticos
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
            Compra y vende televisores, lavadoras, neveras y más, cerca de ti. Lo que ya no usas
            puede ser justo lo que alguien necesita.
          </p>
          <SearchBar size="lg" className="mt-8 max-w-2xl" />
        </div>
      </section>
    </div>
  );
}
