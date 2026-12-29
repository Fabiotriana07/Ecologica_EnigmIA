import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { ListingCard } from "@/features/listings/components/ListingCard";
import type { ListingCardData } from "@/types";

function card(overrides: Partial<ListingCardData> = {}): ListingCardData {
  return {
    id: 7,
    slug: "nevera-samsung",
    title: "Nevera Samsung 300 L",
    price: 850_000,
    previous_price: null,
    is_negotiable: false,
    condition: "good",
    functional_status: "working",
    status: "active",
    cover: { sm: "/media/a-sm.webp", md: "/media/a-md.webp", width: 800, height: 600 },
    images_count: 3,
    city: { name: "Medellín", department: "Antioquia" },
    published_at: new Date().toISOString(),
    category: { icon: "refrigerator" },
    ...overrides,
  };
}

function renderCard(data: ListingCardData) {
  return render(
    <MemoryRouter>
      <ListingCard listing={data} />
    </MemoryRouter>,
  );
}

describe("ListingCard", () => {
  it("muestra precio, título, ciudad y enlaza al detalle", () => {
    renderCard(card());
    expect(screen.getByText("$ 850.000")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Nevera Samsung 300 L" })).toBeInTheDocument();
    expect(screen.getByText("Medellín")).toBeInTheDocument();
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

  it("marca la baja de precio y el estado vendido", () => {
    renderCard(card({ previous_price: 1_000_000, status: "sold" }));
    expect(screen.getByText("Bajó de precio")).toBeInTheDocument();
    expect(screen.getByText("$ 1.000.000")).toHaveClass("line-through");
    expect(screen.getByText("Vendido")).toBeInTheDocument();
  });

  it("sin precio ni título no se rompe", () => {
    renderCard(card({ price: null, title: null }));
    expect(screen.getByText("Sin precio")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Publicación sin título" })).toBeInTheDocument();
  });
});
