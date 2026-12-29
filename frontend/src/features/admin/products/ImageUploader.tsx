import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, GripVertical, ImagePlus, Star, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";

import { Spinner } from "@/components/common/States";
import { adminKeys } from "@/features/admin/api";
import { downscaleImage, validateFile } from "@/lib/image-resize";
import { api, errorMessage, uploadWithProgress } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { AdminProduct, ProductImage } from "@/types";

function uploadProductImage(
  productId: number,
  file: Blob,
  filename: string,
  onProgress?: (fraction: number) => void,
) {
  const form = new FormData();
  form.append("file", file, filename);
  return uploadWithProgress<ProductImage>(`/admin/products/${productId}/images`, form, onProgress);
}

function deleteProductImage(productId: number, imageId: number) {
  return api<void>(`/admin/products/${productId}/images/${imageId}`, { method: "DELETE" });
}

function reorderProductImages(productId: number, imageIds: number[]) {
  return api<ProductImage[]>(`/admin/products/${productId}/images/order`, {
    method: "PUT",
    body: { image_ids: imageIds },
  });
}

interface PendingUpload {
  id: string;
  previewUrl: string;
  progress: number;
  error?: string;
  file: File;
}

const MAX_IMAGES = 10;

function SortableTile({
  image,
  index,
  onDelete,
  onMakeCover,
  disabled,
}: {
  image: ProductImage;
  index: number;
  onDelete: () => void;
  onMakeCover: () => void;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: image.id,
    disabled,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group relative aspect-square overflow-hidden rounded-lg border bg-muted",
        isDragging && "z-10 shadow-(--shadow-float) ring-2 ring-primary",
      )}
    >
      <img
        src={image.sm}
        alt={`Foto ${index + 1}`}
        className="size-full object-cover"
        draggable={false}
      />
      {index === 0 ? (
        <span className="absolute top-1.5 left-1.5 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
          Portada
        </span>
      ) : null}
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Mover foto ${index + 1}. Usa las flechas para cambiar su posición.`}
        className="absolute inset-0 cursor-grab touch-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset active:cursor-grabbing"
      >
        <GripVertical
          className="absolute right-1.5 bottom-1.5 size-5 rounded bg-black/45 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100"
          aria-hidden="true"
        />
      </button>
      <div className="absolute top-1.5 right-1.5 flex gap-1">
        {index > 0 ? (
          <button
            type="button"
            onClick={onMakeCover}
            disabled={disabled}
            className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            aria-label={`Usar la foto ${index + 1} como portada`}
            title="Usar como portada"
          >
            <Star className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onDelete}
          disabled={disabled}
          className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-destructive focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          aria-label={`Borrar la foto ${index + 1}`}
          title="Borrar"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

export function ImageUploader({
  product,
  invalid,
  onUploadingChange,
}: {
  product: AdminProduct;
  invalid?: boolean;
  /** Avisa si hay fotos subiendo (para no avanzar de paso a medias). */
  onUploadingChange?: (uploading: boolean) => void;
}) {
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const images = product.images;
  const uploading = pending.some((p) => !p.error);
  const slots = MAX_IMAGES - images.length - pending.filter((p) => !p.error).length;

  useEffect(() => {
    onUploadingChange?.(uploading);
  }, [uploading, onUploadingChange]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function setImages(next: ProductImage[]) {
    qc.setQueryData<AdminProduct>(adminKeys.product(product.id), (old) =>
      old ? { ...old, images: next } : old,
    );
  }

  async function refresh() {
    await qc.invalidateQueries({ queryKey: adminKeys.product(product.id) });
    void qc.invalidateQueries({ queryKey: adminKeys.all });
  }

  async function uploadOne(item: PendingUpload) {
    try {
      const { blob, name } = await downscaleImage(item.file);
      await uploadProductImage(product.id, blob, name, (fraction) =>
        setPending((list) =>
          list.map((p) => (p.id === item.id ? { ...p, progress: fraction } : p)),
        ),
      );
      setPending((list) => list.filter((p) => p.id !== item.id));
      URL.revokeObjectURL(item.previewUrl);
      await refresh();
    } catch (err) {
      setPending((list) =>
        list.map((p) =>
          p.id === item.id ? { ...p, error: errorMessage(err, "No se pudo subir.") } : p,
        ),
      );
    }
  }

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    const allowed = list.slice(0, Math.max(slots, 0));
    if (list.length > allowed.length) {
      toast.warning(`Puedes subir máximo ${MAX_IMAGES} fotos.`);
    }
    const items: PendingUpload[] = [];
    for (const file of allowed) {
      const problem = validateFile(file);
      if (problem) {
        toast.error(`${file.name}: ${problem}`);
        continue;
      }
      items.push({
        id: crypto.randomUUID(),
        previewUrl: URL.createObjectURL(file),
        progress: 0,
        file,
      });
    }
    if (!items.length) return;
    setPending((p) => [...p, ...items]);
    // De a una para no saturar la conexión del celular.
    for (const item of items) await uploadOne(item);
  }

  async function persistOrder(next: ProductImage[], previous: ProductImage[]) {
    setImages(next);
    setBusy(true);
    try {
      const saved = await reorderProductImages(
        product.id,
        next.map((i) => i.id),
      );
      setImages(saved);
      void qc.invalidateQueries({ queryKey: adminKeys.all });
    } catch (err) {
      setImages(previous);
      toast.error(errorMessage(err, "No pudimos guardar el orden."));
    } finally {
      setBusy(false);
    }
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = images.findIndex((i) => i.id === active.id);
    const to = images.findIndex((i) => i.id === over.id);
    if (from < 0 || to < 0) return;
    void persistOrder(arrayMove(images, from, to), images);
  }

  async function onDelete(image: ProductImage) {
    const previous = images;
    setImages(images.filter((i) => i.id !== image.id));
    try {
      await deleteProductImage(product.id, image.id);
      await refresh();
    } catch (err) {
      setImages(previous);
      toast.error(errorMessage(err, "No pudimos borrar la foto."));
    }
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) void addFiles(e.dataTransfer.files);
  }

  return (
    <div className="space-y-4">
      {images.length || pending.length ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={images.map((i) => i.id)} strategy={rectSortingStrategy}>
            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4" aria-label="Fotos del producto">
              {images.map((image, index) => (
                <SortableTile
                  key={image.id}
                  image={image}
                  index={index}
                  disabled={busy}
                  onDelete={() => void onDelete(image)}
                  onMakeCover={() => void persistOrder(arrayMove(images, index, 0), images)}
                />
              ))}
              {pending.map((p) => (
                <li
                  key={p.id}
                  className="relative aspect-square overflow-hidden rounded-lg border bg-muted"
                >
                  <img
                    src={p.previewUrl}
                    alt=""
                    className={cn("size-full object-cover", !p.error && "opacity-60")}
                  />
                  {p.error ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-destructive/80 p-2 text-center text-xs text-white">
                      <AlertCircle className="size-5" aria-hidden="true" />
                      <span className="line-clamp-3">{p.error}</span>
                      <button
                        type="button"
                        onClick={() => setPending((list) => list.filter((x) => x.id !== p.id))}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/20 px-2 py-1 font-medium"
                      >
                        <X className="size-3" aria-hidden="true" /> Quitar
                      </button>
                    </div>
                  ) : (
                    <div
                      className="absolute inset-x-2 bottom-2"
                      role="progressbar"
                      aria-valuenow={Math.round(p.progress * 100)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Subiendo foto"
                    >
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/60">
                        <div
                          className="h-full rounded-full bg-primary transition-[width] duration-200"
                          style={{ width: `${Math.max(p.progress * 100, 6)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      ) : null}

      {slots > 0 ? (
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-card px-6 py-9 text-center transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
            dragOver ? "border-primary bg-secondary/60" : "hover:border-primary/50",
            invalid && !images.length && "border-destructive/60",
          )}
        >
          <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
            <ImagePlus className="size-6" aria-hidden="true" />
          </span>
          <span className="text-[15px] font-semibold">
            {images.length ? "Agregar más fotos" : "Agrega fotos de tu aparato"}
          </span>
          <span className="text-sm text-muted-foreground">
            Toca para elegir o arrástralas aquí · JPG, PNG o WebP · hasta {slots} más
          </span>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            onChange={(e) => {
              if (e.target.files) void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">Llegaste al máximo de {MAX_IMAGES} fotos.</p>
      )}

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span className="tabular">
          {images.length}/{MAX_IMAGES} fotos
        </span>
        {busy ? (
          <span className="inline-flex items-center gap-2">
            <Spinner className="[&_svg]:size-4" label="Guardando orden" /> Guardando orden…
          </span>
        ) : images.length > 1 ? (
          <span>Arrastra para ordenar. La primera es la portada.</span>
        ) : null}
      </div>
    </div>
  );
}
