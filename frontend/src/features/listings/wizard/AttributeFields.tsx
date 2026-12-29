import { ChoiceChips } from "@/components/common/Choice";
import { Field } from "@/components/common/Field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AttributeValues } from "@/features/listings/wizard/attributes";
import type { AttributeField, AttributeSchema } from "@/types";

function FieldControl({
  field,
  value,
  onChange,
  invalid,
  id,
  "aria-describedby": describedBy,
}: {
  field: AttributeField;
  value: AttributeValues[string];
  onChange: (value: AttributeValues[string]) => void;
  invalid: boolean;
  id?: string;
  "aria-describedby"?: string;
}) {
  const a11y = { id, "aria-describedby": describedBy };
  if (field.type === "boolean") {
    return (
      <ChoiceChips
        label={field.label}
        invalid={invalid}
        value={value === true ? "true" : value === false ? "false" : null}
        onChange={(v) => onChange(v === null ? null : v === "true")}
        options={[
          { value: "true", label: "Sí" },
          { value: "false", label: "No" },
        ]}
      />
    );
  }
  if (field.type === "select") {
    const options = field.options ?? [];
    if (options.length <= 5) {
      return (
        <ChoiceChips
          label={field.label}
          invalid={invalid}
          value={value ? String(value) : null}
          onChange={(v) => onChange(v as string | null)}
          options={options.map((o) => ({ value: o, label: o }))}
        />
      );
    }
    return (
      <Select value={value ? String(value) : ""} onValueChange={(v) => onChange(v)}>
        <SelectTrigger
          className="h-11 w-full bg-card text-base"
          aria-label={field.label}
          aria-invalid={invalid || undefined}
        >
          <SelectValue placeholder="Elige una opción" />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  if (field.type === "number") {
    return (
      <div className="relative">
        <Input
          {...a11y}
          inputMode="decimal"
          value={value === null || value === undefined ? "" : String(value)}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^\d.,]/g, "");
            onChange(raw === "" ? null : raw);
          }}
          className={field.unit ? "pr-20" : undefined}
          aria-invalid={invalid || undefined}
          placeholder={
            field.min != null && field.max != null ? `${field.min} a ${field.max}` : undefined
          }
        />
        {field.unit ? (
          <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">
            {field.unit}
          </span>
        ) : null}
      </div>
    );
  }
  return (
    <Input
      {...a11y}
      value={value === null || value === undefined ? "" : String(value)}
      maxLength={field.max_length ?? 80}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={invalid || undefined}
    />
  );
}

export function AttributeFields({
  schema,
  values,
  errors,
  onChange,
}: {
  schema: AttributeSchema;
  values: AttributeValues;
  errors: Record<string, string>;
  onChange: (key: string, value: AttributeValues[string]) => void;
}) {
  if (!schema.fields.length) return null;
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {schema.fields.map((field) => {
        const wide = field.type === "select" || field.type === "boolean";
        const control = (
          <FieldControl
            field={field}
            value={values[field.key]}
            invalid={Boolean(errors[field.key])}
            onChange={(v) => onChange(field.key, v)}
          />
        );
        return wide ? (
          <fieldset key={field.key} className="space-y-2 sm:col-span-2">
            <legend className="text-sm font-medium">
              {field.label}
              {!field.required ? (
                <span className="font-normal text-muted-foreground"> (opcional)</span>
              ) : null}
            </legend>
            {control}
            {errors[field.key] ? (
              <p className="text-sm text-destructive">{errors[field.key]}</p>
            ) : null}
          </fieldset>
        ) : (
          <Field
            key={field.key}
            label={field.label}
            optional={!field.required}
            error={errors[field.key]}
            description={field.help ?? undefined}
          >
            {control}
          </Field>
        );
      })}
    </div>
  );
}
