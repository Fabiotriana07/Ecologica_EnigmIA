import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { ProductCard } from "@/features/products/components/ProductCard";
import type { ProductCardData } from "@/types";

function card(overrides: Partial<ProductCardData> = {}): ProductCardData {
  return {
    id: 7,
    slug: "nevera-samsung",
    title: "Nevera Samsung 300 L",
    price: 850_000,
    compare_at_price: null,
    condition: "good",
    functional_status: "working",
    in_stock: true,
    stock: 5,
    cover: { sm: "/media/a-sm.webp", md: "/media/a-md.webp", width: 800, height: 600 },
    images_count: 3,
    category: { id: 1, slug: "neveras", name: "Neveras", icon: "refrigerator" },
    brand: "Samsung",
    rating_avg: 0,
    rating_count: 0,
    is_featured: false,
    warranty_months: 6,
    published_at: new Date().toISOString(),
    is_favorite: false,
    ...overrides,
  };
}

function renderCard(data: ProductCardData) {
  return render(
    <MemoryRouter>
      <ProductCard product={data} />
    </MemoryRouter>,
  );
}

describe("ProductCard", () => {
  it("muestra precio, título, garantía y enlaza al detalle", () => {
    renderCard(card());
    expect(screen.getByText("$ 850.000")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Nevera Samsung 300 L" })).toBeInTheDocument();
    expect(screen.getByText("Garantía 6 meses")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/p/7/nevera-samsung");
    const img = screen.getByRole("img", { name: "Nevera Samsung 300 L" });
    expect(img).toHaveAttribute("srcset", expect.stringContaining("400w"));
    expect(screen.getByText(/fotos/)).toBeInTheDocument();
  });

  it("sin foto usa el ícono de la categoría en lugar de una imagen rota", () => {
    renderCard(card({ cover: null, images_count: 0 }));
    expect(screen.queryByRole("img", { name: "Nevera Samsung 300 L" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Nevera Samsung 300 L" })).toBeInTheDocument();
  });

  it("un título larguísimo sin espacios se recorta en dos líneas y se puede partir", () => {
    const long = "SuperTelevisorInteligenteUltraHD4KconHDRyDolbyVisionDeCincuentaYCincoPulgadasXL";
    renderCard(card({ title: long }));
    const heading = screen.getByRole("heading", { name: long });
    expect(heading).toHaveClass("line-clamp-2", "break-words");
  });

  it("muestra el descuento contra el precio anterior", () => {
    renderCard(card({ compare_at_price: 1_000_000 }));
    expect(screen.getByText("−15 %")).toBeInTheDocument();
    expect(screen.getByText("$ 1.000.000")).toHaveClass("line-through");
  });

  it("avisa cuando queda poco y cuando está agotado", () => {
    const { unmount } = renderCard(card({ stock: 1 }));
    expect(screen.getByText("¡Última unidad!")).toBeInTheDocument();
    unmount();
    renderCard(card({ stock: 0, in_stock: false }));
    expect(screen.getByText("Agotado")).toBeInTheDocument();
  });

  it("sin precio ni título no se rompe", () => {
    renderCard(card({ price: null, title: null }));
    expect(screen.getByText("Sin precio")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Producto" })).toBeInTheDocument();
  });
});
