import { Pencil, Plus } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { CategoryIcon } from "@/components/common/CategoryIcon";
import { Field, FormError } from "@/components/common/Field";
import { ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminApi, useAdminAction, useAdminCategories } from "@/features/admin/api";
import { AttributeFields } from "@/features/admin/products/AttributeFields";
import type { AttributeValues } from "@/features/admin/products/attributes";
import { ApiError, errorMessage } from "@/lib/api";
import { CATEGORY_ICON_NAMES } from "@/lib/category-icons";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminCategory, AttributeSchema } from "@/types";

interface Draft {
  id?: number;
  parent_id: number | null;
  slug: string;
  name: string;
  icon: string;
  description: string;
  avg_weight_kg: string;
  sort_order: string;
  is_active: boolean;
  schemaText: string;
}

function toDraft(c: AdminCategory | null, parentId: number | null): Draft {
  return {
    id: c?.id,
    parent_id: c?.parent_id ?? parentId,
    slug: c?.slug ?? "",
    name: c?.name ?? "",
    icon: c?.icon ?? "package",
    description: c?.description ?? "",
    avg_weight_kg: c?.avg_weight_kg != null ? String(c.avg_weight_kg) : "",
    sort_order: String(c?.sort_order ?? 0),
    is_active: c?.is_active ?? true,
    schemaText: JSON.stringify(c?.attribute_schema ?? { fields: [] }, null, 2),
  };
}

const FIELD_TYPES = ["text", "number", "select", "boolean"];

/** Minimal shape check so a half-typed schema never crashes the live preview. */
function fieldProblem(f: unknown, i: number): string | null {
  const field = (f ?? {}) as Record<string, unknown>;
  const where = `Campo ${i + 1}`;
  if (typeof field.key !== "string" || typeof field.label !== "string")
    return `${where}: necesita "key" y "label" de texto.`;
  if (!FIELD_TYPES.includes(String(field.type)))
    return `${where}: "type" debe ser text, number, select o boolean.`;
  if (field.type === "select" && !Array.isArray(field.options))
    return `${where}: un select necesita "options": [...].`;
  return null;
}

function parseSchema(text: string): { schema: AttributeSchema | null; error: string | null } {
  let value: AttributeSchema;
  try {
    value = JSON.parse(text) as AttributeSchema;
  } catch {
    return { schema: null, error: "JSON no válido." };
  }
  if (!value || !Array.isArray(value.fields))
    return { schema: null, error: 'Debe tener la forma {"fields": [...]}' };
  const problem = (value.fields as unknown[])
    .map(fieldProblem)
    .find((p): p is string => p !== null);
  return problem ? { schema: null, error: problem } : { schema: value, error: null };
}

function CategoryEditor({
  draft,
  groups,
  onClose,
}: {
  draft: Draft;
  groups: AdminCategory[];
  onClose: () => void;
}) {
  const [d, setD] = useState(draft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [preview, setPreview] = useState<AttributeValues>({});
  const save = useAdminAction(adminApi.saveCategory);
  const isLeaf = d.parent_id !== null;

  const parsed = useMemo(() => parseSchema(d.schemaText), [d.schemaText]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (parsed.error) {
      setErrors({ attribute_schema: parsed.error });
      return;
    }
    const body: Record<string, unknown> = {
      name: d.name,
      icon: d.icon,
      description: d.description || null,
      avg_weight_kg: d.avg_weight_kg ? Number(d.avg_weight_kg) : null,
      sort_order: Number(d.sort_order) || 0,
      is_active: d.is_active,
      attribute_schema: isLeaf ? parsed.schema : { fields: [] },
    };
    if (!d.id) {
      body.slug = d.slug;
      body.parent_id = d.parent_id;
    }
    try {
      await save.mutateAsync({ id: d.id, body });
      toast.success(d.id ? "Categoría actualizada" : "Categoría creada");
      onClose();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields);
      else setFormError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <FormError message={formError} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" error={errors.name}>
            <Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
          </Field>
          <Field
            label="Slug"
            error={errors.slug}
            description={d.id ? "No se puede cambiar." : "minúsculas-con-guiones"}
          >
            <Input
              value={d.slug}
              disabled={Boolean(d.id)}
              onChange={(e) => setD({ ...d, slug: e.target.value })}
            />
          </Field>
        </div>
        {!d.id ? (
          <Field label="Grupo" error={errors.parent_id} controlId="category-parent">
            <Select
              value={d.parent_id ? String(d.parent_id) : "none"}
              onValueChange={(v) => setD({ ...d, parent_id: v === "none" ? null : Number(v) })}
            >
              <SelectTrigger id="category-parent" className="h-11 w-full bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Es un grupo (primer nivel)</SelectItem>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={String(g.id)}>
                    Dentro de «{g.name}»
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Ícono" error={errors.icon} controlId="category-icon">
            <Select value={d.icon} onValueChange={(v) => setD({ ...d, icon: v })}>
              <SelectTrigger id="category-icon" className="h-11 w-full bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORY_ICON_NAMES.map((name) => (
                  <SelectItem key={name} value={name}>
                    <CategoryIcon icon={name} className="size-4" aria-hidden="true" /> {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Peso (kg)" optional error={errors.avg_weight_kg}>
            <Input
              inputMode="decimal"
              value={d.avg_weight_kg}
              onChange={(e) => setD({ ...d, avg_weight_kg: e.target.value })}
            />
          </Field>
          <Field label="Orden" error={errors.sort_order}>
            <Input
              inputMode="numeric"
              value={d.sort_order}
              onChange={(e) => setD({ ...d, sort_order: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Descripción" optional error={errors.description}>
          <Input
            value={d.description}
            maxLength={300}
            onChange={(e) => setD({ ...d, description: e.target.value })}
          />
        </Field>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
          Visible en la tienda
          <Switch checked={d.is_active} onCheckedChange={(v) => setD({ ...d, is_active: v })} />
        </label>
        {isLeaf ? (
          <Field
            label="Ficha técnica (JSON)"
            error={errors.attribute_schema ?? parsed.error ?? undefined}
            description='Tipos: text, number, select (con "options") y boolean. Marca "filterable": true para usarla en filtros.'
          >
            <Textarea
              rows={14}
              spellCheck={false}
              value={d.schemaText}
              onChange={(e) => setD({ ...d, schemaText: e.target.value })}
              className="[field-sizing:fixed] max-h-[26rem] overflow-y-auto font-mono text-xs leading-relaxed"
            />
          </Field>
        ) : null}
      </div>
      <div className="space-y-3 lg:sticky lg:top-0 lg:self-start">
        <p className="text-sm font-semibold">Vista previa del formulario</p>
        <div className="max-h-[60dvh] overflow-y-auto rounded-lg border bg-muted/30 p-4">
          {isLeaf && parsed.error ? (
            <p className="text-sm text-muted-foreground">
              Corrige el JSON para ver cómo queda el formulario.
            </p>
          ) : isLeaf && parsed.schema?.fields.length ? (
            <AttributeFields
              schema={parsed.schema}
              values={preview}
              errors={{}}
              onChange={(key, value) => setPreview((p) => ({ ...p, [key]: value }))}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {isLeaf
                ? "Agrega campos al JSON para verlos aquí."
                : "Los grupos no tienen ficha técnica."}
            </p>
          )}
        </div>
        <DialogFooter className="pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? <Spinner label="Guardando" /> : null}
            Guardar
          </Button>
        </DialogFooter>
      </div>
    </form>
  );
}

export default function AdminCategoriesPage() {
  const query = useAdminCategories();
  const [editing, setEditing] = useState<Draft | null>(null);

  if (query.isPending) {
    return (
      <div className="flex justify-center py-16 text-primary">
        <Spinner className="[&_svg]:size-7" />
      </div>
    );
  }
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  const groups = query.data.filter((c) => c.parent_id === null);
  const childrenOf = (id: number) => query.data.filter((c) => c.parent_id === id);

  return (
    <div className="space-y-5">
      <title>Categorías · Panel</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">Categorías</h1>
          <p className="mt-1 text-muted-foreground">
            Grupos, subcategorías y sus fichas técnicas. No se borran: se ocultan.
          </p>
        </div>
        <Button onClick={() => setEditing(toDraft(null, null))}>
          <Plus aria-hidden="true" /> Nueva categoría
        </Button>
      </div>
      <div className="space-y-3">
        {groups.map((g) => (
          <section key={g.id} className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3">
              <CategoryIcon icon={g.icon} className="size-5 text-primary" aria-hidden="true" />
              <p
                className={cn(
                  "flex-1 font-semibold",
                  !g.is_active && "text-muted-foreground line-through",
                )}
              >
                {g.name}
              </p>
              <Button size="sm" variant="ghost" onClick={() => setEditing(toDraft(null, g.id))}>
                <Plus aria-hidden="true" /> Subcategoría
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Editar ${g.name}`}
                onClick={() => setEditing(toDraft(g, null))}
              >
                <Pencil />
              </Button>
            </div>
            <ul className="divide-y">
              {childrenOf(g.id).map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <CategoryIcon
                    icon={c.icon}
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span
                    className={cn("flex-1", !c.is_active && "text-muted-foreground line-through")}
                  >
                    {c.name}
                  </span>
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    {pluralize(
                      (c.attribute_schema as unknown as AttributeSchema).fields?.length ?? 0,
                      "campo",
                      "campos",
                    )}{" "}
                    · {pluralize(c.products_count, "producto", "productos")}
                    {c.avg_weight_kg != null ? ` · ${c.avg_weight_kg} kg` : ""}
                  </span>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Editar ${c.name}`}
                    onClick={() => setEditing(toDraft(c, c.parent_id))}
                  >
                    <Pencil />
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? `Editar «${editing.name}»` : "Nueva categoría"}
            </DialogTitle>
            <DialogDescription>
              Los cambios en la ficha técnica aplican al editar cada producto.
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <CategoryEditor
              key={editing.id ?? `new-${editing.parent_id}`}
              draft={editing}
              groups={groups}
              onClose={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
