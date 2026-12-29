import { GalleryHorizontal, ImageUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Field, FormError } from "@/components/common/Field";
import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Switch } from "@/components/ui/switch";
import { adminApi, useAdminAction, useAdminBanners, type BannerBody } from "@/features/admin/api";
import { ApiError, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { downscaleImage, validateFile } from "@/lib/image-resize";
import { cn } from "@/lib/utils";
import type { AdminBanner } from "@/types";

const STATUS: Record<AdminBanner["status"], { label: string; cls: string }> = {
  live: { label: "En el inicio", cls: "bg-cond-like-new-bg text-cond-like-new-fg" },
  scheduled: { label: "Programado", cls: "bg-cond-good-bg text-cond-good-fg" },
  expired: { label: "Vencido", cls: "bg-muted text-muted-foreground" },
  inactive: { label: "Inactivo", cls: "bg-muted text-muted-foreground" },
  no_image: { label: "Falta la imagen", cls: "bg-cond-fair-bg text-cond-fair-fg" },
};

/** ISO (UTC) → valor de <input type="datetime-local"> en la hora local. */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function fromLocalInput(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

function BannerEditor({ banner, onClose }: { banner: AdminBanner | null; onClose: () => void }) {
  const save = useAdminAction(adminApi.saveBanner);
  const upload = useAdminAction(adminApi.uploadBannerImage);
  const [title, setTitle] = useState(banner?.title ?? "");
  const [subtitle, setSubtitle] = useState(banner?.subtitle ?? "");
  const [ctaLabel, setCtaLabel] = useState(banner?.cta_label ?? "");
  const [linkUrl, setLinkUrl] = useState(banner?.link_url ?? "");
  const [showText, setShowText] = useState(banner?.show_text ?? true);
  const [sortOrder, setSortOrder] = useState(String(banner?.sort_order ?? 0));
  const [active, setActive] = useState(banner?.is_active ?? true);
  const [startsAt, setStartsAt] = useState(toLocalInput(banner?.starts_at));
  const [endsAt, setEndsAt] = useState(toLocalInput(banner?.ends_at));
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const savedId = useRef<number | undefined>(banner?.id);

  const filePreview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(
    () => () => {
      if (filePreview) URL.revokeObjectURL(filePreview);
    },
    [filePreview],
  );
  const preview = filePreview ?? banner?.image?.md ?? null;

  function body(isActive: boolean): BannerBody {
    return {
      title,
      subtitle: subtitle.trim() || null,
      cta_label: ctaLabel.trim() || null,
      link_url: linkUrl.trim() || null,
      show_text: showText,
      sort_order: Number(sortOrder || 0),
      is_active: isActive,
      starts_at: fromLocalInput(startsAt),
      ends_at: fromLocalInput(endsAt),
    };
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setError(null);
    if (!banner?.image && !file && active) {
      setErrors({ image: "Elige la imagen del banner." });
      return;
    }
    setBusy(true);
    try {
      // Sin imagen todavía no se puede activar: se guarda, se sube la imagen y luego se activa.
      const needsImageFirst = !banner?.image;
      let saved = await save.mutateAsync({
        id: savedId.current,
        body: body(needsImageFirst ? false : active),
      });
      // Si la subida de la imagen falla, el reintento edita este mismo banner.
      savedId.current = saved.id;
      if (file) {
        const { blob, name } = await downscaleImage(file);
        saved = await upload.mutateAsync({ id: saved.id, file: blob, name });
      }
      if (needsImageFirst && active) {
        await save.mutateAsync({ id: saved.id, body: body(true) });
      }
      toast.success(banner ? "Banner actualizado" : "Banner creado");
      onClose();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{banner ? "Editar banner" : "Nuevo banner"}</DialogTitle>
          <DialogDescription>
            Se muestra en el carrusel del inicio, en el orden indicado y solo entre sus fechas.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5" noValidate>
          <FormError message={error} />

          <div>
            <div
              className={cn(
                "relative flex aspect-[3/1] items-center overflow-hidden rounded-lg border bg-muted",
                errors.image && "border-destructive",
              )}
            >
              {preview ? (
                <img src={preview} alt="" className="absolute inset-0 size-full object-cover" />
              ) : null}
              {preview && showText ? (
                <div
                  className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent"
                  aria-hidden="true"
                />
              ) : null}
              {showText ? (
                <div
                  className={cn(
                    "relative max-w-[60%] px-6",
                    preview ? "text-white" : "text-foreground",
                  )}
                >
                  <p className="text-lg leading-tight font-bold sm:text-2xl">
                    {title || "Título del banner"}
                  </p>
                  {subtitle ? <p className="mt-1 text-xs sm:text-sm">{subtitle}</p> : null}
                  {ctaLabel ? (
                    <span className="mt-2 inline-block rounded-md border bg-white px-3 py-1.5 text-xs font-semibold text-foreground">
                      {ctaLabel}
                    </span>
                  ) : null}
                </div>
              ) : null}
              {!preview ? (
                <p className="absolute inset-x-0 bottom-3 text-center text-sm text-muted-foreground">
                  Aún no hay imagen
                </p>
              ) : null}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="Imagen del banner"
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  e.target.value = "";
                  if (!chosen) return;
                  const problem = validateFile(chosen);
                  if (problem) {
                    setErrors((x) => ({ ...x, image: problem }));
                    return;
                  }
                  setErrors((x) => ({ ...x, image: "" }));
                  setFile(chosen);
                }}
              />
              <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
                <ImageUp aria-hidden="true" /> {preview ? "Cambiar imagen" : "Subir imagen"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Horizontal, recomendado 1920 × 640 px (mínimo 960 px de ancho). En el celular se
                recorta por los lados: deja lo importante a la derecha del centro.
              </p>
            </div>
            {errors.image ? <p className="mt-1 text-sm text-destructive">{errors.image}</p> : null}
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-sm">
            Escribir el título, el texto y el botón sobre la imagen
            <Switch
              checked={showText}
              onCheckedChange={setShowText}
              aria-label="Escribir el texto sobre la imagen"
            />
          </label>

          <Field
            label="Título"
            error={errors.title}
            description={
              showText
                ? undefined
                : "No se ve, pero lo leen los lectores de pantalla: describe la imagen."
            }
          >
            <Input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Texto" optional error={errors.subtitle}>
              <Input
                value={subtitle}
                maxLength={160}
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </Field>
            <Field label="Texto del botón" optional error={errors.cta_label}>
              <Input
                value={ctaLabel}
                maxLength={30}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Ver ofertas"
              />
            </Field>
          </div>
          <Field
            label="Enlace"
            optional
            error={errors.link_url}
            description="Una página de la tienda (/ofertas, /categoria/neveras) o un enlace https://"
          >
            <Input
              value={linkUrl}
              maxLength={300}
              onChange={(e) => setLinkUrl(e.target.value.trim())}
              placeholder="/ofertas"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Desde" optional error={errors.starts_at}>
              <Input
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </Field>
            <Field label="Hasta" optional error={errors.ends_at}>
              <Input
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            </Field>
            <Field label="Orden" error={errors.sort_order} description="Menor = primero.">
              <Input
                inputMode="numeric"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value.replace(/\D/g, "").slice(0, 3))}
              />
            </Field>
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-sm">
            Activo
            <Switch checked={active} onCheckedChange={setActive} aria-label="Banner activo" />
          </label>
          {errors.is_active ? <p className="text-sm text-destructive">{errors.is_active}</p> : null}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner label="Guardando" /> : null}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminBannersPage() {
  const query = useAdminBanners();
  const remove = useAdminAction(adminApi.deleteBanner);
  const [editing, setEditing] = useState<AdminBanner | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminBanner | null>(null);

  return (
    <div className="space-y-5">
      <title>Banners · Panel</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">Banners</h1>
          <p className="mt-1 text-muted-foreground">
            El carrusel de promociones del inicio. Usa imágenes propias o el material oficial que te
            entregue cada marca.
          </p>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus aria-hidden="true" /> Nuevo banner
        </Button>
      </div>

      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState
          icon={GalleryHorizontal}
          title="Todavía no hay banners"
          description="Mientras no haya ninguno, el inicio muestra una portada con los destacados."
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {query.data.map((b) => (
            <li key={b.id} className="overflow-hidden rounded-xl border bg-card">
              <div className="relative aspect-[3/1] bg-muted">
                {b.image ? (
                  <img src={b.image.md} alt="" className="size-full object-cover" />
                ) : (
                  <p className="flex size-full items-center justify-center text-sm text-muted-foreground">
                    Sin imagen
                  </p>
                )}
                <span
                  className={cn(
                    "absolute top-2 left-2 rounded-full px-2.5 py-1 text-xs font-semibold",
                    STATUS[b.status].cls,
                  )}
                >
                  {STATUS[b.status].label}
                </span>
              </div>
              <div className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-semibold break-words">{b.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Orden {b.sort_order}
                    {b.link_url ? ` · ${b.link_url}` : ""}
                    {b.starts_at ? ` · desde ${formatDate(b.starts_at)}` : ""}
                    {b.ends_at ? ` · hasta ${formatDate(b.ends_at)}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Editar «${b.title}»`}
                    onClick={() => setEditing(b)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Borrar «${b.title}»`}
                    onClick={() => setDeleting(b)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing ? (
        <BannerEditor
          key={editing === "new" ? "new" : editing.id}
          banner={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}

      <AlertDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Borrar este banner?</AlertDialogTitle>
            <AlertDialogDescription>
              «{deleting?.title}» deja de verse en el inicio y se borra su imagen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                deleting &&
                remove.mutate(
                  { id: deleting.id },
                  {
                    onSuccess: () => toast.success("Banner borrado"),
                    onError: (err) => toast.error(errorMessage(err)),
                  },
                )
              }
            >
              Borrar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
