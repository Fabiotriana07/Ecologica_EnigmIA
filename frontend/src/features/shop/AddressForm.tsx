import { useState, type FormEvent } from "react";

import { CityCombobox } from "@/components/common/CityCombobox";
import { Field, FormError } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useSaveAddress, useShippingCities } from "@/features/shop/api";
import { ApiError, errorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import type { Address, City } from "@/types";

export function AddressForm({
  address,
  defaultName,
  defaultPhone,
  onSaved,
  onCancel,
  submitLabel = "Guardar dirección",
}: {
  address?: Address;
  defaultName?: string;
  defaultPhone?: string | null;
  onSaved: (address: Address) => void;
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const save = useSaveAddress();
  const { data: shippingCities } = useShippingCities();
  const [city, setCity] = useState<City | null>(address?.city ?? null);
  const [form, setForm] = useState({
    label: address?.label ?? "",
    recipient_name: address?.recipient_name ?? defaultName ?? "",
    phone: address?.phone ?? defaultPhone ?? "",
    address_line: address?.address_line ?? "",
    address_extra: address?.address_extra ?? "",
    neighborhood: address?.neighborhood ?? "",
    notes: address?.notes ?? "",
    is_default: address?.is_default ?? false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const rate = city ? shippingCities?.find((c) => c.city.id === city.id) : undefined;

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!city) {
      setErrors({ city_id: "Elige la ciudad." });
      return;
    }
    try {
      const saved = await save.mutateAsync({
        id: address?.id,
        data: {
          ...form,
          label: form.label || null,
          address_extra: form.address_extra || null,
          neighborhood: form.neighborhood || null,
          notes: form.notes || null,
          city_id: city.id,
        },
      });
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields);
      else setFormError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormError message={formError} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Quién recibe" error={errors.recipient_name}>
          <Input
            autoComplete="name"
            value={form.recipient_name}
            onChange={(e) => set("recipient_name", e.target.value)}
          />
        </Field>
        <Field label="Celular de contacto" error={errors.phone}>
          <Input
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="300 123 4567"
            value={form.phone}
            onChange={(e) => set("phone", e.target.value)}
          />
        </Field>
      </div>
      <Field
        label="Ciudad"
        error={errors.city_id}
        description={
          city
            ? rate
              ? `Envío: ${rate.price ? formatPrice(rate.price) : "gratis"} · ${rate.days_min}–${rate.days_max} días hábiles`
              : "Por ahora no hacemos envíos a esta ciudad. Puedes guardarla, pero no comprar con ella."
            : undefined
        }
      >
        <CityCombobox value={city} onChange={setCity} invalid={Boolean(errors.city_id)} />
      </Field>
      <Field label="Dirección" error={errors.address_line}>
        <Input
          autoComplete="street-address"
          placeholder="Cra. 43A # 12-30"
          value={form.address_line}
          onChange={(e) => set("address_line", e.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Apartamento, torre, casa" optional error={errors.address_extra}>
          <Input
            value={form.address_extra}
            onChange={(e) => set("address_extra", e.target.value)}
          />
        </Field>
        <Field label="Barrio" optional error={errors.neighborhood}>
          <Input value={form.neighborhood} onChange={(e) => set("neighborhood", e.target.value)} />
        </Field>
      </div>
      <Field label="Indicaciones para la entrega" optional error={errors.notes}>
        <Input
          maxLength={200}
          placeholder="Ej.: portería 24 horas, timbre dañado…"
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <Field label="Nombre para reconocerla" optional error={errors.label}>
          <Input
            maxLength={40}
            placeholder="Casa, oficina…"
            value={form.label}
            onChange={(e) => set("label", e.target.value)}
          />
        </Field>
        <label className="flex h-11 cursor-pointer items-center justify-between gap-3 rounded-md border px-3 text-sm">
          Usar como predeterminada
          <Switch
            checked={form.is_default}
            onCheckedChange={(v) => set("is_default", v)}
            aria-label="Usar como predeterminada"
          />
        </label>
      </div>
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        ) : null}
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? <Spinner label="Guardando" /> : null}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
