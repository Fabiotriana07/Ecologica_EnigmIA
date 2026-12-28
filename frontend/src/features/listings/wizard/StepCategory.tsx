import { Lightbulb } from "lucide-react";
import { useState, type FormEvent } from "react";

import { ChoiceChips } from "@/components/common/Choice";
import { Field, FormError } from "@/components/common/Field";
import { Skeleton } from "@/components/ui/skeleton";
import { findCategory, useCategories } from "@/features/catalog/api";
import { titleIssue } from "@/features/listings/wizard/schemas";
import { StepFooter } from "@/features/listings/wizard/StepFooter";
import { Input } from "@/components/ui/input";
import { CategoryIcon } from "@/components/common/CategoryIcon";
import { cn } from "@/lib/utils";
import type { OwnerListing } from "@/types";

export function StepCategory({
  listing,
  onSubmit,
  pending,
  serverError,
}: {
  listing: OwnerListing | undefined;
  onSubmit: (values: { category_id: number; title: string }) => void;
  pending: boolean;
  serverError: string | null;
}) {
  const { data: tree, isPending } = useCategories();
  const initial = findCategory(tree, { id: listing?.category_id });
  const locked = Boolean(listing && listing.status !== "draft");

  const [groupId, setGroupId] = useState<number | null>(null);
  const [leafId, setLeafId] = useState<number | null>(listing?.category_id ?? null);
  const [title, setTitle] = useState(listing?.title ?? "");
  const [errors, setErrors] = useState<{ category?: string; title?: string }>({});

  const activeGroupId = groupId ?? initial?.parent?.id ?? null;
  const group = tree?.find((g) => g.id === activeGroupId) ?? null;

  function selectGroup(id: number) {
    setGroupId(id);
    const g = tree?.find((x) => x.id === id);
    const children = g?.children ?? [];
    setLeafId(children.length === 1 ? children[0].id : null);
    setErrors((e) => ({ ...e, category: undefined }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!leafId) next.category = "Elige qué tipo de aparato vendes.";
    const issue = titleIssue(title);
    if (issue) next.title = issue;
    setErrors(next);
    if (Object.keys(next).length || !leafId) return;
    onSubmit({ category_id: leafId, title: title.trim().replace(/\s+/g, " ") });
  }

  return (
    <form onSubmit={submit} noValidate>
      <FormError message={serverError} />
      <section aria-labelledby="cat-title">
        <h2 id="cat-title" className="font-sans text-lg font-semibold tracking-normal">
          ¿Qué vas a vender?
        </h2>
        {locked ? (
          <p className="mt-1 text-sm text-muted-foreground">
            La categoría no se puede cambiar en una publicación ya publicada.
          </p>
        ) : null}
        {isPending ? (
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {Array.from({ length: 9 }).map((_, i) => (
              <Skeleton key={i} className="h-20 rounded-lg" />
            ))}
          </div>
        ) : (
          <div
            role="radiogroup"
            aria-label="Grupo de categoría"
            className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3"
          >
            {tree?.map((g) => {
              const selected = g.id === activeGroupId;
              return (
                <button
                  key={g.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={locked && !selected}
                  onClick={() => selectGroup(g.id)}
                  className={cn(
                    "flex cursor-pointer flex-col items-start gap-2 rounded-lg border bg-card p-3.5 text-left transition-[border-color,background-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45",
                    selected
                      ? "border-primary bg-secondary/70 shadow-[inset_0_0_0_1px_var(--primary)]"
                      : "hover:border-foreground/25",
                    errors.category && !selected && "border-destructive/40",
                  )}
                >
                  <CategoryIcon
                    icon={g.icon}
                    className={cn("size-6", selected ? "text-primary" : "text-muted-foreground")}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="text-sm leading-tight font-semibold">{g.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {group && (group.children?.length ?? 0) > 1 ? (
          <div className="mt-5 space-y-2">
            <p className="text-sm font-medium">Tipo de aparato</p>
            <ChoiceChips
              label="Tipo de aparato"
              allowEmpty={false}
              value={leafId ? String(leafId) : null}
              onChange={(v) => {
                if (locked) return;
                setLeafId(v ? Number(v) : null);
                setErrors((e) => ({ ...e, category: undefined }));
              }}
              options={(group.children ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            />
          </div>
        ) : null}
        {errors.category ? (
          <p className="mt-2 text-sm text-destructive">{errors.category}</p>
        ) : null}
      </section>

      <section className="mt-8 space-y-3">
        <Field
          label="Título de la publicación"
          error={errors.title}
          counter={{ value: title.length, max: 80 }}
        >
          <Input
            value={title}
            maxLength={80}
            onChange={(e) => {
              setTitle(e.target.value);
              if (errors.title) setErrors((x) => ({ ...x, title: undefined }));
            }}
            placeholder="Ej.: Nevera Samsung 300 L No Frost"
          />
        </Field>
        <p className="flex items-start gap-2 rounded-lg bg-muted/70 px-3.5 py-3 text-sm text-muted-foreground">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-highlight" aria-hidden="true" />
          Incluye la marca, el modelo y lo más importante (tamaño, capacidad). Los títulos claros
          aparecen más en las búsquedas.
        </p>
      </section>

      <StepFooter pending={pending} nextLabel={listing ? "Guardar y seguir" : "Continuar"} />
    </form>
  );
}
