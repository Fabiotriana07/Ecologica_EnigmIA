import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, CircleDot, CircleX, Lightbulb } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import { ChoiceCards } from "@/components/common/Choice";
import { Field, FormError } from "@/components/common/Field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { findCategory, schemaOf, useCategories } from "@/features/catalog/api";
import { AttributeFields } from "@/features/listings/wizard/AttributeFields";
import { validateAttributes, type AttributeValues } from "@/features/listings/wizard/attributes";
import { detailsSchema, type DetailsValues } from "@/features/listings/wizard/schemas";
import { StepFooter } from "@/features/listings/wizard/StepFooter";
import { CONDITION_DESCRIPTIONS, CONDITION_LABELS, FUNCTIONAL_LABELS } from "@/lib/constants";
import type { ListingUpdate, OwnerListing } from "@/types";

const conditionOptions = (Object.keys(CONDITION_LABELS) as (keyof typeof CONDITION_LABELS)[]).map(
  (value) => ({
    value,
    label: CONDITION_LABELS[value],
    description: CONDITION_DESCRIPTIONS[value],
  }),
);

const functionalOptions = [
  {
    value: "working" as const,
    label: FUNCTIONAL_LABELS.working,
    description: "Lo probaste y todo sirve.",
    icon: <CircleCheck className="size-5 text-success" aria-hidden="true" />,
  },
  {
    value: "partially_working" as const,
    label: FUNCTIONAL_LABELS.partially_working,
    description: "Prende, pero algo no sirve bien.",
    icon: <CircleDot className="size-5 text-warning" aria-hidden="true" />,
  },
  {
    value: "not_working" as const,
    label: FUNCTIONAL_LABELS.not_working,
    description: "Para reparar o repuestos.",
    icon: <CircleX className="size-5 text-destructive" aria-hidden="true" />,
  },
];

export function StepDetails({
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
  const { data: tree } = useCategories();
  const category = findCategory(tree, { id: listing.category_id })?.category;
  const schema = schemaOf(category);

  const [attributes, setAttributes] = useState<AttributeValues>(
    (listing.attributes ?? {}) as AttributeValues,
  );
  const [attrErrors, setAttrErrors] = useState<Record<string, string>>({});

  const form = useForm<DetailsValues>({
    resolver: zodResolver(detailsSchema),
    defaultValues: {
      brand: listing.brand ?? "",
      model: listing.model ?? "",
      year: listing.year ? String(listing.year) : "",
      condition: listing.condition ?? undefined,
      functional_status: listing.functional_status ?? undefined,
      fault_description: listing.fault_description ?? "",
      description: listing.description ?? "",
    },
  });
  const { errors } = form.formState;
  const functional = useWatch({ control: form.control, name: "functional_status" });
  const description = useWatch({ control: form.control, name: "description" }) ?? "";
  const fault = useWatch({ control: form.control, name: "fault_description" }) ?? "";

  // Errores que devolvió el servidor (p. ej. attributes.capacity_kg)
  const serverAttrErrors = Object.fromEntries(
    Object.entries(serverFields)
      .filter(([k]) => k.startsWith("attributes."))
      .map(([k, v]) => [k.slice("attributes.".length), v]),
  );
  const shownAttrErrors = { ...serverAttrErrors, ...attrErrors };

  const submit = form.handleSubmit(
    (values) => {
      const { cleaned, errors: aErrors } = validateAttributes(schema, attributes, {
        partial: false,
      });
      setAttrErrors(aErrors);
      if (Object.keys(aErrors).length) return;
      onSubmit({
        brand: values.brand || null,
        model: values.model || null,
        year: values.year ? Number(values.year) : null,
        condition: values.condition,
        functional_status: values.functional_status,
        fault_description: values.functional_status === "working" ? null : values.fault_description,
        description: values.description,
        attributes: cleaned,
      });
    },
    () => {
      const { errors: aErrors } = validateAttributes(schema, attributes, { partial: false });
      setAttrErrors(aErrors);
    },
  );

  const fieldError = (name: keyof DetailsValues) => errors[name]?.message ?? serverFields[name];

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <FormError message={serverError} />

      <section className="space-y-3">
        <h2 className="font-sans text-lg font-semibold tracking-normal">Estado del aparato</h2>
        <Controller
          control={form.control}
          name="condition"
          render={({ field }) => (
            <ChoiceCards
              name="condition"
              label="Estado del aparato"
              value={field.value}
              onChange={field.onChange}
              options={conditionOptions}
              invalid={Boolean(fieldError("condition"))}
            />
          )}
        />
        {fieldError("condition") ? (
          <p className="text-sm text-destructive">{fieldError("condition")}</p>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="font-sans text-lg font-semibold tracking-normal">¿Funciona?</h2>
        <Controller
          control={form.control}
          name="functional_status"
          render={({ field }) => (
            <ChoiceCards
              name="functional_status"
              label="¿Funciona?"
              columns={3}
              value={field.value}
              onChange={field.onChange}
              options={functionalOptions}
              invalid={Boolean(fieldError("functional_status"))}
            />
          )}
        />
        {fieldError("functional_status") ? (
          <p className="text-sm text-destructive">{fieldError("functional_status")}</p>
        ) : null}
        {functional && functional !== "working" ? (
          <Field
            label="Describe la falla"
            error={fieldError("fault_description")}
            counter={{ value: fault.length, max: 500 }}
            description="Ser claro con las fallas genera confianza y evita malos ratos."
          >
            <Textarea
              rows={3}
              maxLength={500}
              placeholder="Ej.: El centrifugado hace ruido, pero lava bien."
              {...form.register("fault_description")}
            />
          </Field>
        ) : null}
      </section>

      {schema.fields.length ? (
        <section className="space-y-4">
          <div>
            <h2 className="font-sans text-lg font-semibold tracking-normal">Ficha técnica</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Estos datos ayudan a que te encuentren con los filtros.
            </p>
          </div>
          <AttributeFields
            schema={schema}
            values={attributes}
            errors={shownAttrErrors}
            onChange={(key, value) => {
              setAttributes((a) => ({ ...a, [key]: value }));
              if (attrErrors[key]) setAttrErrors(({ [key]: _, ...rest }) => rest);
            }}
          />
        </section>
      ) : null}

      <section className="space-y-4">
        <h2 className="font-sans text-lg font-semibold tracking-normal">Marca y modelo</h2>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Marca" optional error={fieldError("brand")}>
            <Input placeholder="Samsung, LG, Haceb…" maxLength={40} {...form.register("brand")} />
          </Field>
          <Field label="Modelo" optional error={fieldError("model")}>
            <Input placeholder="Ej.: UN50AU7000" maxLength={60} {...form.register("model")} />
          </Field>
          <Field label="Año de compra" optional error={fieldError("year")}>
            <Input
              inputMode="numeric"
              maxLength={4}
              placeholder="2019"
              {...form.register("year")}
            />
          </Field>
        </div>
      </section>

      <section className="space-y-3">
        <Field
          label="Descripción"
          error={fieldError("description")}
          counter={{ value: description.length, max: 3000 }}
        >
          <Textarea
            rows={6}
            maxLength={3000}
            placeholder="Cuenta cuánto tiempo lo usaste, por qué lo vendes, qué incluye y cualquier detalle que deba saber quien compra."
            {...form.register("description")}
          />
        </Field>
        <p className="flex items-start gap-2 rounded-lg bg-muted/70 px-3.5 py-3 text-sm text-muted-foreground">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-highlight" aria-hidden="true" />
          Las publicaciones con una buena descripción reciben más mensajes. Menciona accesorios,
          garantía y por qué lo vendes.
        </p>
      </section>

      <StepFooter onBack={onBack} pending={pending} />
    </form>
  );
}
