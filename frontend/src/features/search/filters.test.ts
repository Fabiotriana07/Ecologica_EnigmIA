import { describe, expect, it } from "vitest";

import {
  countActiveFilters,
  filtersToQuery,
  filtersToSearchParams,
  parseFilters,
} from "@/features/search/filters";

describe("parseFilters", () => {
  it("lee filtros válidos e ignora basura", () => {
    const f = parseFilters(
      new URLSearchParams(
        "q=tv%20samsung&price_min=100000&price_max=abc&condition=good,roto,like_new&negotiable=true&page=-2&sort=hack&city_id=5",
      ),
    );
    expect(f.q).toBe("tv samsung");
    expect(f.price_min).toBe(100000);
    expect(f.price_max).toBeUndefined();
    expect(f.condition).toEqual(["good", "like_new"]);
    expect(f.negotiable).toBe(true);
    expect(f.page).toBe(1);
    expect(f.sort).toBe("relevance");
    expect(f.city_id).toBe(5);
  });

  it("solo acepta atributos con una categoría en la ruta", () => {
    const params = new URLSearchParams("attr_smart_tv=true&attr_bad%20key=1");
    expect(parseFilters(params).attrs).toEqual({});
    expect(parseFilters(params, "televisores").attrs).toEqual({ attr_smart_tv: "true" });
  });
});

describe("ida y vuelta por la URL", () => {
  it("conserva los filtros y omite valores por defecto", () => {
    const original = parseFilters(
      new URLSearchParams("condition=good&delivery=pickup&page=3&attr_capacity_kg_min=10"),
      "lavadoras",
    );
    const params = filtersToSearchParams(original);
    expect(params.toString()).toBe("condition=good&delivery=pickup&page=3&attr_capacity_kg_min=10");
    expect(parseFilters(params, "lavadoras")).toEqual(original);
    expect(countActiveFilters(original)).toBe(3);
  });

  it("arma la query de la API con la categoría y el orden", () => {
    const q = filtersToQuery(parseFilters(new URLSearchParams("brand=LG"), "neveras"));
    expect(q).toEqual({ category: "neveras", brand: "LG", sort: "recent" });
  });
});
