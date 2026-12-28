import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { ChoiceChips } from "@/components/common/Choice";
import { Field, FormError } from "@/components/common/Field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { CityCombobox } from "@/features/listings/components/CityCombobox";
import { priceSchema, type PriceValues } from "@/features/listings/wizard/schemas";
import { StepFooter } from "@/features/listings/wizard/StepFooter";
import { DELIVERY_LABELS, type DeliveryOption } from "@/lib/constants";
import { formatThousands, parseDigits } from "@/lib/format";
import type { City, ListingUpdate, OwnerListing } from "@/types";

const WARRANTY_OPTIONS = [
  { value: "none", label: "Sin garantía" },
  { value: "7", label: "7 días" },
  { value: "15", label: "15 días" },
  { value: "30", label: "30 días" },
  { value: "60", label: "60 días" },
  { value: "90", label: "90 días" },
];

export function StepPrice({
  listing,
  onSubmit,
  onBack,
  pending,
  serverError,
  serverFields,
}: {
  listing: OwnerListing;
  onSubmit: (changes: ListingUpdate) => void;
  onBack: () => void;
  pending: boolean;
  serverError: string | null;
  serverFields: Record<string, string>;
}) {
  const [city, setCity] = useState<City | null>(listing.city ?? null);
  const form = useForm<PriceValues>({
    resolver: zodResolver(priceSchema),
    defaultValues: {
      price: listing.price ?? (undefined as unknown as number),
      is_negotiable: listing.is_negotiable,
      city_id: listing.city?.id ?? (undefined as unknown as number),
      neighborhood: listing.neighborhood ?? "",
      delivery_options: (listing.delivery_options as DeliveryOption[]) ?? [],
      warranty_days: listing.warranty_days ?? null,
    },
  });
  const { errors } = form.formState;
  const err = (name: keyof PriceValues) => errors[name]?.message ?? serverFields[name];

  const submit = form.handleSubmit((v) =>
    onSubmit({
      price: v.price,
      is_negotiable: v.is_negotiable,
      city_id: v.city_id,
      neighborhood: v.neighborhood || null,
      delivery_options: v.delivery_options,
      warranty_days: v.warranty_days || null,
    }),
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <FormError message={serverError} />

      <section className="space-y-4">
        <h2 className="font-sans text-lg font-semibold tracking-normal">Precio</h2>
        <Controller
          control={form.control}
          name="price"
          render={({ field }) => (
            <Field
              label="¿Cuánto pides?"
              error={err("price")}
              description="En pesos colombianos. Mira cuánto cuestan aparatos parecidos antes de decidir."
            >
              <div className="relative max-w-xs">
                <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-lg font-semibold text-muted-foreground">
                  $
                </span>
                <Input
                  inputMode="numeric"
                  autoComplete="off"
                  value={formatThousands(field.value)}
                  onChange={(e) => field.onChange(parseDigits(e.target.value) ?? undefined)}
                  onBlur={field.onBlur}
                  placeholder="450.000"
                  className="h-12 pl-8 text-lg font-semibold tabular"
                />
              </div>
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="is_negotiable"
          render={({ field }) => (
            <label className="flex max-w-md cursor-pointer items-center justify-between gap-4 rounded-lg border bg-card p-4">
              <span>
                <span className="block text-sm font-medium">El precio es negociable</span>
                <span className="block text-sm text-muted-foreground">
                  Mostramos el sello «Negociable» y recibirás ofertas.
                </span>
              </span>
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                aria-label="El precio es negociable"
              />
            </label>
          )}
        />
      </section>

      <section className="space-y-4">
        <h2 className="font-sans text-lg font-semibold tracking-normal">Ubicación</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="city_id"
            render={({ field }) => (
              <Field label="Ciudad" error={err("city_id")}>
                <CityCombobox
                  value={city}
                  invalid={Boolean(err("city_id"))}
                  onChange={(c) => {
                    setCity(c);
                    field.onChange(c?.id);
                  }}
                />
              </Field>
            )}
          />
          <Field
            label="Barrio"
            optional
            error={err("neighborhood")}
            description="Nunca pongas tu dirección exacta."
          >
            <Input maxLength={60} placeholder="Ej.: Laureles" {...form.register("neighborhood")} />
          </Field>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-sans text-lg font-semibold tracking-normal">Entrega y garantía</h2>
        <Controller
          control={form.control}
          name="delivery_options"
          render={({ field }) => (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">¿Cómo lo puede recibir quien compra?</legend>
              <ChoiceChips
                multiple
                label="Formas de entrega"
                value={field.value}
                invalid={Boolean(err("delivery_options"))}
                onChange={(v) => field.onChange((v as string[]) ?? [])}
                options={(Object.keys(DELIVERY_LABELS) as DeliveryOption[]).map((k) => ({
                  value: k,
                  label: DELIVERY_LABELS[k],
                }))}
              />
              {err("delivery_options") ? (
                <p className="text-sm text-destructive">{err("delivery_options")}</p>
              ) : null}
            </fieldset>
          )}
        />
        <Controller
          control={form.control}
          name="warranty_days"
          render={({ field }) => (
            <Field
              label="¿Ofreces garantía?"
              optional
              description="Una garantía corta da mucha tranquilidad."
            >
              <Select
                value={field.value ? String(field.value) : "none"}
                onValueChange={(v) => field.onChange(v === "none" ? null : Number(v))}
              >
                <SelectTrigger className="h-11 w-full max-w-xs bg-card text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WARRANTY_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        />
      </section>

      <StepFooter onBack={onBack} pending={pending} />
    </form>
  );
}
