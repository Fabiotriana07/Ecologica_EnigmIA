import type { OwnerListing } from "@/types";

export const STEPS = [
  { id: 1, label: "Categoría", short: "Qué vendes" },
  { id: 2, label: "Detalles", short: "Detalles" },
  { id: 3, label: "Fotos", short: "Fotos" },
  { id: 4, label: "Precio y entrega", short: "Precio" },
  { id: 5, label: "Revisar", short: "Revisar" },
] as const;

export type StepId = (typeof STEPS)[number]["id"];

const STEP_FIELDS: Record<Exclude<StepId, 5>, (key: string) => boolean> = {
  1: (k) => k === "title" || k === "category_id",
  2: (k) =>
    [
      "description",
      "condition",
      "functional_status",
      "fault_description",
      "brand",
      "model",
      "year",
    ].includes(k) || k.startsWith("attributes."),
  3: (k) => k === "images",
  4: (k) => ["price", "city_id", "delivery_options", "neighborhood", "warranty_days"].includes(k),
};

/** Paso al que pertenece un campo con problema. */
export function stepForField(key: string): StepId {
  for (const id of [1, 2, 3, 4] as const) if (STEP_FIELDS[id](key)) return id;
  return 2;
}

export function isStepComplete(listing: OwnerListing | undefined, step: StepId): boolean {
  if (!listing) return false;
  if (step === 5) return listing.status !== "draft";
  const issues = Object.keys(listing.publish_issues ?? {});
  return !issues.some((k) => STEP_FIELDS[step](k));
}
