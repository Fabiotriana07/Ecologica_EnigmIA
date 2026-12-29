import type { AttributeField, AttributeSchema } from "@/types";

export type AttributeValues = Record<string, string | number | boolean | null | undefined>;

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : String(n).replace(".", ",");
}

/** Misma lógica que el backend (services/attributes.py). Devuelve valores limpios y errores. */
export function validateAttributes(
  schema: AttributeSchema,
  values: AttributeValues,
  { partial }: { partial: boolean },
): { cleaned: Record<string, string | number | boolean>; errors: Record<string, string> } {
  const cleaned: Record<string, string | number | boolean> = {};
  const errors: Record<string, string> = {};

  for (const field of schema.fields) {
    const raw = values[field.key];
    const empty = raw === null || raw === undefined || (typeof raw === "string" && !raw.trim());
    if (empty) {
      if (field.required && !partial) errors[field.key] = "Este campo es obligatorio.";
      continue;
    }
    if (field.type === "number") {
      const n = typeof raw === "number" ? raw : Number(String(raw).replace(",", "."));
      if (Number.isNaN(n) || typeof raw === "boolean") {
        errors[field.key] = "Debe ser un número.";
      } else if (field.integer && !Number.isInteger(n)) {
        errors[field.key] = "Debe ser un número entero.";
      } else if (field.min != null && n < field.min) {
        errors[field.key] = `Debe ser mayor o igual a ${fmt(field.min)}.`;
      } else if (field.max != null && n > field.max) {
        errors[field.key] = `Debe ser menor o igual a ${fmt(field.max)}.`;
      } else {
        cleaned[field.key] = n;
      }
    } else if (field.type === "boolean") {
      cleaned[field.key] = raw === true || raw === "true";
    } else if (field.type === "select") {
      if (field.options?.includes(String(raw))) cleaned[field.key] = String(raw);
      else errors[field.key] = "Elige una opción de la lista.";
    } else {
      const text = String(raw).trim().replace(/\s+/g, " ");
      const limit = field.max_length ?? 80;
      if (text.length > limit) errors[field.key] = `Debe tener máximo ${limit} caracteres.`;
      else cleaned[field.key] = text;
    }
  }
  return { cleaned, errors };
}

export function attributeDisplay(field: AttributeField, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (field.type === "boolean") return value ? "Sí" : "No";
  if (field.type === "number") {
    const n = Number(value);
    const text = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(n);
    return field.unit ? `${text} ${field.unit}` : text;
  }
  return String(value);
}
