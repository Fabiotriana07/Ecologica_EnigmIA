import { describe, expect, it } from "vitest";

import { buildQuery } from "@/lib/api";
import { formatPrice, formatThousands, parseDigits, pluralize } from "@/lib/format";

describe("formatPrice", () => {
  it("formatea pesos colombianos sin decimales", () => {
    expect(formatPrice(450000)).toBe("$ 450.000");
    expect(formatPrice(100000000)).toBe("$ 100.000.000");
    expect(formatPrice(1000)).toBe("$ 1.000");
  });
});

describe("parseDigits / formatThousands", () => {
  it("convierte texto con separadores a número", () => {
    expect(parseDigits("1.250.000")).toBe(1250000);
    expect(parseDigits("$ 45 000")).toBe(45000);
    expect(parseDigits("")).toBeNull();
    expect(parseDigits("abc")).toBeNull();
  });

  it("formatea miles con punto", () => {
    expect(formatThousands(1250000)).toBe("1.250.000");
    expect(formatThousands(null)).toBe("");
  });
});

describe("pluralize", () => {
  it("usa singular o plural", () => {
    expect(pluralize(1, "resultado", "resultados")).toBe("1 resultado");
    expect(pluralize(1200, "resultado", "resultados")).toBe("1.200 resultados");
  });
});

describe("buildQuery", () => {
  it("omite vacíos y une listas con coma", () => {
    expect(
      buildQuery({ q: "tv", page: 2, empty: "", none: undefined, cond: ["good", "fair"] }),
    ).toBe("?q=tv&page=2&cond=good%2Cfair");
    expect(buildQuery({})).toBe("");
  });
});
