import { z } from "zod";

export const CURRENT_YEAR = new Date().getFullYear();

export function titleIssue(title: string): string | null {
  const t = title.trim();
  if (t.length < 10) return "El título debe tener al menos 10 caracteres.";
  if (t.length > 80) return "Debe tener máximo 80 caracteres.";
  const letters = [...t].filter((c) => /\p{L}/u.test(c));
  if (letters.length >= 6) {
    const upper = letters.filter((c) => c === c.toUpperCase() && c !== c.toLowerCase()).length;
    if (upper / letters.length > 0.7) return "Evita escribir todo en mayúsculas.";
  }
  return null;
}

export const detailsSchema = z
  .object({
    brand: z.string().trim().max(40, "Máximo 40 caracteres."),
    model: z.string().trim().max(60, "Máximo 60 caracteres."),
    year: z
      .string()
      .trim()
      .refine((v) => !v || (/^\d{4}$/.test(v) && Number(v) >= 1970 && Number(v) <= CURRENT_YEAR), {
        message: `Escribe un año entre 1970 y ${CURRENT_YEAR}.`,
      }),
    condition: z.enum(["like_new", "good", "fair", "for_parts"], {
      error: "Elige el estado del aparato.",
    }),
    functional_status: z.enum(["working", "partially_working", "not_working"], {
      error: "Cuéntanos si el aparato funciona.",
    }),
    fault_description: z.string().trim().max(500, "Máximo 500 caracteres."),
    description: z
      .string()
      .trim()
      .min(30, "La descripción debe tener al menos 30 caracteres.")
      .max(3000, "Máximo 3.000 caracteres."),
  })
  .superRefine((d, ctx) => {
    if (d.functional_status !== "working" && d.fault_description.length < 10) {
      ctx.addIssue({
        code: "custom",
        path: ["fault_description"],
        message: "Describe la falla (al menos 10 caracteres).",
      });
    }
  });

export type DetailsValues = z.input<typeof detailsSchema>;

export const priceSchema = z.object({
  price: z
    .number({ error: "Ponle un precio." })
    .int()
    .min(1000, "El precio mínimo es $ 1.000.")
    .max(100_000_000, "El precio máximo es $ 100.000.000."),
  is_negotiable: z.boolean(),
  city_id: z.number({ error: "Elige la ciudad donde está el aparato." }),
  neighborhood: z.string().trim().max(60, "Máximo 60 caracteres."),
  delivery_options: z
    .array(z.enum(["pickup", "seller_delivers", "shipping_agreed"]))
    .min(1, "Elige al menos una forma de entrega."),
  warranty_days: z.number().int().min(0).max(365).nullable(),
});

export type PriceValues = z.input<typeof priceSchema>;
