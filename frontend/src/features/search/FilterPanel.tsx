import { ChevronRight } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";

import { ChoiceChips } from "@/components/common/Choice";
import { CategoryIcon } from "@/components/common/CategoryIcon";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useCity } from "@/features/browse/api";
import { findCategory, schemaOf, useCategories } from "@/features/catalog/api";
import { CityCombobox } from "@/features/listings/components/CityCombobox";
import type { ListingFilters } from "@/features/search/filters";
import {
  CONDITION_LABELS,
  DELIVERY_LABELS,
  FUNCTIONAL_LABELS,
  type Condition,
  type DeliveryOption,
  type FunctionalStatus,
} from "@/lib/constants";
import { formatThousands, parseDigits } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AttributeField } from "@/types";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b py-5 first:pt-0 last:border-b-0">
      <h3 className="mb-3 font-sans text-sm font-semibold tracking-normal">{title}</h3>
      {children}
    </section>
  );
}

function CheckList<T extends string>({
  options,
  selected,
  onChange,
  name,
}: {
  options: Record<T, string>;
  selected: string[];
  onChange: (next: string[]) => void;
  name: string;
}) {
  return (
    <ul className="space-y-2.5">
      {(Object.keys(options) as T[]).map((key) => {
        const id = `${name}-${key}`;
        const checked = selected.includes(key);
        return (
          <li key={key} className="flex items-center gap-2.5">
            <Checkbox
              id={id}
              checked={checked}
              onCheckedChange={(v) =>
                onChange(v ? [...selected, key] : selected.filter((s) => s !== key))
              }
            />
            <label htmlFor={id} className="cursor-pointer text-sm">
              {options[key]}
            </label>
          </li>
        );
      })}
    </ul>
  );
}

function PriceRange({
  min,
  max,
  onApply,
}: {
  min?: number;
  max?: number;
  onApply: (min?: number, max?: number) => void;
}) {
  const [lo, setLo] = useState(formatThousands(min));
  const [hi, setHi] = useState(formatThousands(max));
  const [synced, setSynced] = useState(`${min}-${max}`);
  if (synced !== `${min}-${max}`) {
    setSynced(`${min}-${max}`);
    setLo(formatThousands(min));
    setHi(formatThousands(max));
  }
  function apply(e?: FormEvent) {
    e?.preventDefault();
    onApply(parseDigits(lo) ?? undefined, parseDigits(hi) ?? undefined);
  }
  return (
    <form onSubmit={apply} className="flex items-center gap-2">
      <label className="sr-only" htmlFor="price-min">
        Precio mínimo
      </label>
      <Input
        id="price-min"
        inputMode="numeric"
        placeholder="Mínimo"
        value={lo}
        onChange={(e) => setLo(formatThousands(parseDigits(e.target.value)))}
        onBlur={() => apply()}
        className="h-10 tabular"
      />
      <span className="text-muted-foreground" aria-hidden="true">
        –
      </span>
      <label className="sr-only" htmlFor="price-max">
        Precio máximo
      </label>
      <Input
        id="price-max"
        inputMode="numeric"
        placeholder="Máximo"
        value={hi}
        onChange={(e) => setHi(formatThousands(parseDigits(e.target.value)))}
        onBlur={() => apply()}
        className="h-10 tabular"
      />
      <button type="submit" className="sr-only">
        Aplicar precio
      </button>
    </form>
  );
}

function AttributeFilter({
  field,
  attrs,
  onChange,
}: {
  field: AttributeField;
  attrs: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
}) {
  const key = `attr_${field.key}`;
  const set = (k: string, v: string | null) => {
    const next = { ...attrs };
    if (v) next[k] = v;
    else delete next[k];
    onChange(next);
  };
  if (field.type === "number") {
    return (
      <div className="flex items-center gap-2">
        <Input
          inputMode="decimal"
          placeholder="Desde"
          defaultValue={attrs[`${key}_min`] ?? ""}
          onBlur={(e) => set(`${key}_min`, e.target.value.replace(/[^\d.,]/g, "") || null)}
          className="h-10"
          aria-label={`${field.label} desde`}
        />
        <span className="text-muted-foreground" aria-hidden="true">
          –
        </span>
        <Input
          inputMode="decimal"
          placeholder="Hasta"
          defaultValue={attrs[`${key}_max`] ?? ""}
          onBlur={(e) => set(`${key}_max`, e.target.value.replace(/[^\d.,]/g, "") || null)}
          className="h-10"
          aria-label={`${field.label} hasta`}
        />
        {field.unit ? (
          <span className="shrink-0 text-sm text-muted-foreground">{field.unit}</span>
        ) : null}
      </div>
    );
  }
  if (field.type === "boolean") {
    return (
      <ChoiceChips
        label={field.label}
        value={attrs[key] ?? null}
        onChange={(v) => set(key, (v as string | null) ?? null)}
        options={[
          { value: "true", label: "Sí" },
          { value: "false", label: "No" },
        ]}
      />
    );
  }
  if (field.type === "select") {
    const selected = attrs[key]?.split("|").filter(Boolean) ?? [];
    return (
      <ChoiceChips
        multiple
        label={field.label}
        value={selected}
        onChange={(v) => set(key, (v as string[]).join("|") || null)}
        options={(field.options ?? []).map((o) => ({ value: o, label: o }))}
      />
    );
  }
  return null;
}

export function FilterPanel({
  filters,
  onChange,
  categoryLinks = true,
  className,
}: {
  filters: ListingFilters;
  onChange: (patch: Partial<ListingFilters>) => void;
  /** En escritorio la categoría navega a /categoria/:slug; en el sheet se aplica al final. */
  categoryLinks?: boolean;
  className?: string;
}) {
  const { data: tree } = useCategories();
  const current = findCategory(tree, { slug: filters.category });
  const leaf = current?.parent ? current.category : null;
  const group = current ? (current.parent ?? current.category) : null;
  const schema = schemaOf(leaf);
  const filterable = schema.fields.filter((f) => f.filterable);
  const { data: city } = useCity(filters.city_id);

  const categoryItem = (slug: string | undefined, label: string, icon?: string, depth = 0) => {
    const active = filters.category === slug;
    const content = (
      <>
        {icon ? (
          <CategoryIcon
            icon={icon}
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        ) : null}
        <span className="flex-1 truncate">{label}</span>
        {depth === 0 && slug && !active ? (
          <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
        ) : null}
      </>
    );
    const cls = cn(
      "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
      depth > 0 && "pl-8",
      active ? "bg-secondary font-semibold text-primary" : "hover:bg-muted",
    );
    if (categoryLinks) {
      const params = new URLSearchParams();
      if (filters.q) params.set("q", filters.q);
      const qs = params.toString() ? `?${params}` : "";
      return (
        <Link
          to={slug ? `/categoria/${slug}${qs}` : `/explorar${qs}`}
          className={cls}
          aria-current={active ? "page" : undefined}
        >
          {content}
        </Link>
      );
    }
    return (
      <button
        type="button"
        className={cn(cls, "cursor-pointer")}
        onClick={() => onChange({ category: slug, attrs: {} })}
      >
        {content}
      </button>
    );
  };

  return (
    <div className={className}>
      <Section title="Categoría">
        <nav aria-label="Categorías" className="-mx-2.5 space-y-0.5">
          {categoryItem(undefined, "Todas las categorías")}
          {group ? (
            <>
              {categoryItem(group.slug, group.name, group.icon)}
              {(group.children ?? []).map((c) => (
                <div key={c.id}>{categoryItem(c.slug, c.name, undefined, 1)}</div>
              ))}
            </>
          ) : (
            tree?.map((g) => <div key={g.id}>{categoryItem(g.slug, g.name, g.icon)}</div>)
          )}
        </nav>
      </Section>

      <Section title="Precio">
        <PriceRange
          min={filters.price_min}
          max={filters.price_max}
          onApply={(price_min, price_max) => onChange({ price_min, price_max })}
        />
      </Section>

      <Section title="Ubicación">
        <CityCombobox
          value={city ?? null}
          placeholder="Todas las ciudades"
          label="Ciudad"
          onChange={(c) => onChange({ city_id: c?.id, department_id: undefined })}
        />
        {filters.city_id ? (
          <button
            type="button"
            className="mt-2 cursor-pointer text-sm font-medium text-primary hover:underline"
            onClick={() => onChange({ city_id: undefined })}
          >
            Quitar ciudad
          </button>
        ) : null}
      </Section>

      {filterable.length ? (
        <Section title="Características">
          <div className="space-y-4">
            {filterable.map((field) => (
              <div key={field.key} className="space-y-2">
                <p className="text-sm text-muted-foreground">{field.label}</p>
                <AttributeFilter
                  field={field}
                  attrs={filters.attrs}
                  onChange={(attrs) => onChange({ attrs })}
                />
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      <Section title="Estado">
        <CheckList<Condition>
          name="condition"
          options={CONDITION_LABELS}
          selected={filters.condition}
          onChange={(condition) => onChange({ condition })}
        />
      </Section>

      <Section title="Funcionamiento">
        <CheckList<FunctionalStatus>
          name="functional"
          options={FUNCTIONAL_LABELS}
          selected={filters.functional_status}
          onChange={(functional_status) => onChange({ functional_status })}
        />
      </Section>

      <Section title="Entrega">
        <CheckList<DeliveryOption>
          name="delivery"
          options={DELIVERY_LABELS}
          selected={filters.delivery}
          onChange={(delivery) => onChange({ delivery })}
        />
      </Section>

      <Section title="Más filtros">
        <div className="space-y-3">
          <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
            Precio negociable
            <Switch
              checked={Boolean(filters.negotiable)}
              onCheckedChange={(v) => onChange({ negotiable: v || undefined })}
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
            Con garantía
            <Switch
              checked={Boolean(filters.with_warranty)}
              onCheckedChange={(v) => onChange({ with_warranty: v || undefined })}
            />
          </label>
          <BrandInput value={filters.brand} onApply={(brand) => onChange({ brand })} />
        </div>
      </Section>
    </div>
  );
}

function BrandInput({ value, onApply }: { value?: string; onApply: (v?: string) => void }) {
  const [text, setText] = useState(value ?? "");
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setText(value ?? "");
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onApply(text.trim() || undefined);
      }}
    >
      <label htmlFor="brand-filter" className="mb-1.5 block text-sm">
        Marca
      </label>
      <Input
        id="brand-filter"
        value={text}
        maxLength={40}
        placeholder="Ej.: Samsung"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => onApply(text.trim() || undefined)}
        className="h-10"
      />
    </form>
  );
}
