import { Archive, ArrowLeft, CheckCircle2, ExternalLink, Rocket, Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import { ChoiceCards } from "@/components/common/Choice";
import { Field, FormError, PrefixInput } from "@/components/common/Field";
import { ErrorState, FullPageSpinner, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminApi, useAdminAction, useAdminProduct } from "@/features/admin/api";
import { AttributeFields } from "@/features/admin/products/AttributeFields";
import type { AttributeValues } from "@/features/admin/products/attributes";
import { ImageUploader } from "@/features/admin/products/ImageUploader";
import { schemaOf, useCategories } from "@/features/catalog/api";
import { ProductStatusBadge } from "@/features/products/components/badges";
import { ApiError, errorMessage } from "@/lib/api";
import {
  CONDITION_DESCRIPTIONS,
  CONDITION_LABELS,
  FUNCTIONAL_LABELS,
  type Condition,
  type FunctionalStatus,
} from "@/lib/constants";
import { formatThousands, parseDigits } from "@/lib/format";
import { adminProductPath, productPath } from "@/lib/paths";
import type { AdminProduct } from "@/types";

const ISSUE_LABELS: Record<string, string> = {
  title: "Nombre",
  description: "Descripción",
  condition: "Estado",
  functional_status: "Funcionamiento",
  fault_description: "Falla",
  price: "Precio",
  compare_at_price: "Precio antes",
  images: "Fotos",
};

function CategorySelect({
  value,
  onChange,
  id,
}: {
  value: number | null;
  onChange: (id: number) => void;
  id?: string;
}) {
  const { data: tree } = useCategories();
  return (
    <Select value={value ? String(value) : ""} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger id={id} className="h-11 w-full bg-card">
        <SelectValue placeholder="Elige la categoría" />
      </SelectTrigger>
      <SelectContent>
        {tree?.map((group) => (
          <SelectGroup key={group.id}>
            <SelectLabel>{group.name}</SelectLabel>
            {(group.children ?? []).map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.name}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

function NewProduct() {
  const navigate = useNavigate();
  const create = useAdminAction(adminApi.createProduct);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!categoryId) {
      setError("Elige la categoría.");
      return;
    }
    try {
      const product = await create.mutateAsync({
        category_id: categoryId,
        title: title || undefined,
      });
      navigate(adminProductPath(product.id), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="max-w-xl space-y-5">
      <title>Nuevo producto · Panel</title>
      <Link
        to="/admin/productos"
        className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Productos
      </Link>
      <h1 className="text-2xl font-bold">Nuevo producto</h1>
      <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-5">
        <FormError message={error} />
        <Field label="Categoría" controlId="new-category">
          <CategorySelect id="new-category" value={categoryId} onChange={setCategoryId} />
        </Field>
        <Field
          label="Nombre"
          optional
          description="Marca, modelo y lo más importante (tamaño, capacidad)."
        >
          <Input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? <Spinner label="Creando" /> : null}
          Crear borrador
        </Button>
      </form>
    </div>
  );
}

type Form = {
  category_id: number;
  title: string;
  sku: string;
  brand: string;
  model: string;
  year: string;
  condition: Condition | null;
  functional_status: FunctionalStatus | null;
  fault_description: string;
  description: string;
  price: number | null;
  compare_at_price: number | null;
  stock: string;
  warranty_months: string;
  is_featured: boolean;
  attributes: AttributeValues;
};

function toForm(p: AdminProduct): Form {
  return {
    category_id: p.category_id,
    title: p.title ?? "",
    sku: p.sku ?? "",
    brand: p.brand ?? "",
    model: p.model ?? "",
    year: p.year ? String(p.year) : "",
    condition: (p.condition as Condition | null) ?? null,
    functional_status: (p.functional_status as FunctionalStatus | null) ?? null,
    fault_description: p.fault_description ?? "",
    description: p.description ?? "",
    price: p.price,
    compare_at_price: p.compare_at_price,
    stock: String(p.stock),
    warranty_months: p.warranty_months != null ? String(p.warranty_months) : "",
    is_featured: p.is_featured,
    attributes: (p.attributes ?? {}) as AttributeValues,
  };
}

function Editor({ product }: { product: AdminProduct }) {
  const { data: tree } = useCategories();
  const [form, setForm] = useState<Form>(() => toForm(product));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const save = useAdminAction(adminApi.updateProduct);
  const publish = useAdminAction(adminApi.publishProduct);
  const archive = useAdminAction(adminApi.archiveProduct);
  const leaf = tree?.flatMap((g) => g.children ?? []).find((c) => c.id === form.category_id);
  const schema = schemaOf(leaf);
  const isNew = form.condition === "new";

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  }

  function body() {
    const intOrNull = (v: string) => (v.trim() ? Number(v) : null);
    return {
      category_id: form.category_id,
      title: form.title || null,
      sku: form.sku || null,
      brand: form.brand || null,
      model: form.model || null,
      year: intOrNull(form.year),
      condition: form.condition,
      functional_status: isNew ? "working" : form.functional_status,
      fault_description: form.fault_description || null,
      description: form.description || null,
      price: form.price,
      compare_at_price: form.compare_at_price,
      stock: Number(form.stock || 0),
      warranty_months: intOrNull(form.warranty_months),
      is_featured: form.is_featured,
      attributes: form.attributes,
    } as const;
  }

  async function onSave(e?: FormEvent) {
    e?.preventDefault();
    setFormError(null);
    try {
      const saved = await save.mutateAsync({ id: product.id, body: body() as never });
      setForm(toForm(saved));
      toast.success("Cambios guardados");
      return true;
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) {
        setErrors(err.fields);
        setFormError("Revisa los campos marcados.");
      } else setFormError(errorMessage(err));
      return false;
    }
  }

  async function onPublish() {
    if (!(await onSave())) return;
    try {
      await publish.mutateAsync({ id: product.id });
      toast.success("¡Publicado! Ya está a la venta.");
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields);
      toast.error(errorMessage(err));
    }
  }

  const issues = Object.entries(product.publish_issues);

  return (
    <form onSubmit={onSave} className="space-y-5" noValidate>
      <title>{`${product.title ?? "Producto"} · Panel`}</title>
      <Link
        to="/admin/productos"
        className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Productos
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-bold">
            <span className="truncate">{product.title || "Producto sin nombre"}</span>
            <ProductStatusBadge status={product.status} className="text-sm" />
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {product.sold_count} vendidos · {product.views_count} vistas · {product.favorites_count}{" "}
            en favoritos
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {product.status !== "draft" ? (
            <Button asChild variant="ghost">
              <Link to={productPath(product)} target="_blank">
                <ExternalLink aria-hidden="true" /> Ver en la tienda
              </Link>
            </Button>
          ) : null}
          <Button
            type="submit"
            variant={product.status === "active" ? "default" : "outline"}
            disabled={save.isPending}
          >
            {save.isPending ? <Spinner label="Guardando" /> : <Save aria-hidden="true" />}
            Guardar
          </Button>
          {product.status !== "active" ? (
            <Button
              type="button"
              onClick={() => void onPublish()}
              disabled={publish.isPending || save.isPending}
            >
              <Rocket aria-hidden="true" /> Publicar
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                archive.mutate(
                  { id: product.id },
                  {
                    onSuccess: () => toast.success("Archivado: ya no se muestra en la tienda"),
                    onError: (err) => toast.error(errorMessage(err)),
                  },
                )
              }
            >
              <Archive aria-hidden="true" /> Archivar
            </Button>
          )}
        </div>
      </div>

      <FormError message={formError} />
      {product.status !== "active" ? (
        issues.length ? (
          <div className="rounded-xl border border-highlight/50 bg-highlight/10 p-4 text-sm">
            <p className="font-semibold">Para publicarlo falta:</p>
            <ul className="mt-1 list-disc pl-5">
              {issues.map(([key, message]) => (
                <li key={key}>
                  <strong>
                    {ISSUE_LABELS[key] ?? schema.fields.find((f) => f.key === key)?.label ?? key}:
                  </strong>{" "}
                  {message}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex items-center gap-2 rounded-xl border border-primary/30 bg-secondary/60 p-4 text-sm font-medium">
            <CheckCircle2 className="size-4 text-primary" aria-hidden="true" /> Está completo: ya
            puedes publicarlo.
          </p>
        )
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <section className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Información</h2>
            <Field
              label="Nombre"
              error={errors.title}
              counter={{ value: form.title.length, max: 100 }}
            >
              <Input
                value={form.title}
                maxLength={100}
                onChange={(e) => set("title", e.target.value)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Categoría" error={errors.category_id} controlId="product-category">
                <CategorySelect
                  id="product-category"
                  value={form.category_id}
                  onChange={(v) => set("category_id", v)}
                />
              </Field>
              <Field label="SKU / referencia" optional error={errors.sku}>
                <Input
                  value={form.sku}
                  maxLength={40}
                  onChange={(e) => set("sku", e.target.value.toUpperCase())}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Marca" optional error={errors.brand}>
                <Input
                  value={form.brand}
                  maxLength={40}
                  onChange={(e) => set("brand", e.target.value)}
                />
              </Field>
              <Field label="Modelo" optional error={errors.model}>
                <Input
                  value={form.model}
                  maxLength={60}
                  onChange={(e) => set("model", e.target.value)}
                />
              </Field>
              <Field label="Año" optional error={errors.year}>
                <Input
                  inputMode="numeric"
                  value={form.year}
                  maxLength={4}
                  onChange={(e) => set("year", e.target.value.replace(/\D/g, ""))}
                />
              </Field>
            </div>
            <Field
              label="Descripción"
              error={errors.description}
              counter={{ value: form.description.length, max: 5000 }}
            >
              <Textarea
                rows={6}
                maxLength={5000}
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
          </section>

          <section className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Estado del producto</h2>
            <ChoiceCards<Condition>
              name="condition"
              label="Estado del producto"
              columns={2}
              value={form.condition}
              invalid={Boolean(errors.condition)}
              onChange={(v) => set("condition", v)}
              options={(Object.keys(CONDITION_LABELS) as Condition[]).map((c) => ({
                value: c,
                label: CONDITION_LABELS[c],
                description: CONDITION_DESCRIPTIONS[c],
              }))}
            />
            {errors.condition ? (
              <p className="text-sm text-destructive">{errors.condition}</p>
            ) : null}
            {!isNew ? (
              <>
                <ChoiceCards<FunctionalStatus>
                  name="functional"
                  label="¿Funciona?"
                  columns={3}
                  value={form.functional_status}
                  invalid={Boolean(errors.functional_status)}
                  onChange={(v) => set("functional_status", v)}
                  options={(Object.keys(FUNCTIONAL_LABELS) as FunctionalStatus[]).map((f) => ({
                    value: f,
                    label: FUNCTIONAL_LABELS[f],
                  }))}
                />
                {form.functional_status && form.functional_status !== "working" ? (
                  <Field label="Describe la falla" error={errors.fault_description}>
                    <Textarea
                      rows={2}
                      maxLength={500}
                      value={form.fault_description}
                      onChange={(e) => set("fault_description", e.target.value)}
                    />
                  </Field>
                ) : null}
              </>
            ) : null}
          </section>

          <section className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Ficha técnica</h2>
            {schema.fields.length ? (
              <AttributeFields
                schema={schema}
                values={form.attributes}
                errors={errors}
                onChange={(key, value) => set("attributes", { ...form.attributes, [key]: value })}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Esta categoría no tiene ficha técnica.
              </p>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Precio e inventario</h2>
            <Field label="Precio de venta" error={errors.price}>
              <PrefixInput
                prefix="$"
                inputMode="numeric"
                value={formatThousands(form.price)}
                onChange={(e) => set("price", parseDigits(e.target.value))}
                className="h-11 font-semibold tabular"
              />
            </Field>
            <Field
              label="Precio antes"
              optional
              error={errors.compare_at_price}
              description="Para mostrar el descuento. Debe ser mayor al precio de venta."
            >
              <PrefixInput
                prefix="$"
                inputMode="numeric"
                value={formatThousands(form.compare_at_price)}
                onChange={(e) => set("compare_at_price", parseDigits(e.target.value))}
                className="h-11 tabular"
              />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Inventario" error={errors.stock}>
                <Input
                  inputMode="numeric"
                  value={form.stock}
                  onChange={(e) => set("stock", e.target.value.replace(/\D/g, ""))}
                />
              </Field>
              <Field label="Garantía (meses)" optional error={errors.warranty_months}>
                <Input
                  inputMode="numeric"
                  value={form.warranty_months}
                  onChange={(e) => set("warranty_months", e.target.value.replace(/\D/g, ""))}
                />
              </Field>
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-sm">
              Destacado en el inicio
              <Switch
                checked={form.is_featured}
                onCheckedChange={(v) => set("is_featured", v)}
                aria-label="Destacado en el inicio"
              />
            </label>
          </section>
          <section className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Fotos</h2>
            <p className="text-sm text-muted-foreground">
              La primera es la portada. Arrastra para ordenar.
            </p>
            <ImageUploader product={product} invalid={Boolean(errors.images)} />
          </section>
        </div>
      </div>
    </form>
  );
}

export default function AdminProductEditorPage() {
  const { id } = useParams();
  const productId = Number(id);
  const valid = Number.isInteger(productId) && productId > 0;
  const query = useAdminProduct(valid ? productId : null);

  if (id === "nuevo") return <NewProduct />;
  if (!valid) return <ErrorState title="Ese producto no existe" />;
  if (query.isPending) return <FullPageSpinner />;
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  return <Editor key={`${query.data.id}-${query.data.updated_at}`} product={query.data} />;
}
