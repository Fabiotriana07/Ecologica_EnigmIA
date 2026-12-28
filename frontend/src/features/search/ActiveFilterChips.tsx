import { X } from "lucide-react";

import { useCity } from "@/features/browse/api";
import { findCategory, schemaOf, useCategories } from "@/features/catalog/api";
import type { ListingFilters } from "@/features/search/filters";
import { CONDITION_LABELS, DELIVERY_LABELS, FUNCTIONAL_LABELS } from "@/lib/constants";
import { formatPrice } from "@/lib/format";

interface Chip {
  key: string;
  label: string;
  remove: Partial<ListingFilters>;
}

export function ActiveFilterChips({
  filters,
  onChange,
  onClear,
}: {
  filters: ListingFilters;
  onChange: (patch: Partial<ListingFilters>) => void;
  onClear: () => void;
}) {
  const { data: city } = useCity(filters.city_id);
  const { data: tree } = useCategories();
  const leaf = findCategory(tree, { slug: filters.category });
  const schema = schemaOf(leaf?.parent ? leaf.category : null);

  const chips: Chip[] = [];
  if (filters.city_id) {
    chips.push({ key: "city", label: city?.name ?? "Ciudad", remove: { city_id: undefined } });
  }
  if (filters.price_min || filters.price_max) {
    const label =
      filters.price_min && filters.price_max
        ? `${formatPrice(filters.price_min)} – ${formatPrice(filters.price_max)}`
        : filters.price_min
          ? `Desde ${formatPrice(filters.price_min)}`
          : `Hasta ${formatPrice(filters.price_max ?? 0)}`;
    chips.push({ key: "price", label, remove: { price_min: undefined, price_max: undefined } });
  }
  for (const c of filters.condition) {
    chips.push({
      key: `c-${c}`,
      label: CONDITION_LABELS[c as keyof typeof CONDITION_LABELS],
      remove: { condition: filters.condition.filter((x) => x !== c) },
    });
  }
  for (const s of filters.functional_status) {
    chips.push({
      key: `f-${s}`,
      label: FUNCTIONAL_LABELS[s as keyof typeof FUNCTIONAL_LABELS],
      remove: { functional_status: filters.functional_status.filter((x) => x !== s) },
    });
  }
  for (const d of filters.delivery) {
    chips.push({
      key: `d-${d}`,
      label: DELIVERY_LABELS[d as keyof typeof DELIVERY_LABELS],
      remove: { delivery: filters.delivery.filter((x) => x !== d) },
    });
  }
  if (filters.brand)
    chips.push({ key: "brand", label: filters.brand, remove: { brand: undefined } });
  if (filters.negotiable)
    chips.push({ key: "neg", label: "Negociable", remove: { negotiable: undefined } });
  if (filters.with_warranty) {
    chips.push({ key: "war", label: "Con garantía", remove: { with_warranty: undefined } });
  }
  for (const [k, v] of Object.entries(filters.attrs)) {
    const base = k.replace(/^attr_/, "").replace(/_(min|max)$/, "");
    const field = schema.fields.find((f) => f.key === base);
    const name = field?.label ?? base;
    const value =
      v === "true"
        ? "Sí"
        : v === "false"
          ? "No"
          : `${v.split("|").join(", ")}${field?.unit ? ` ${field.unit}` : ""}`;
    const prefix = k.endsWith("_min") ? "desde " : k.endsWith("_max") ? "hasta " : "";
    const rest = { ...filters.attrs };
    delete rest[k];
    chips.push({ key: k, label: `${name}: ${prefix}${value}`, remove: { attrs: rest } });
  }

  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Filtros activos">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => onChange(chip.remove)}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border bg-card pr-2 pl-3 text-sm transition-colors hover:border-foreground/30"
          aria-label={`Quitar filtro ${chip.label}`}
        >
          {chip.label}
          <X className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </button>
      ))}
      <button
        type="button"
        onClick={onClear}
        className="cursor-pointer px-1 text-sm font-medium text-primary hover:underline"
      >
        Limpiar todo
      </button>
    </div>
  );
}
