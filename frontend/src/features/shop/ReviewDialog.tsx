import { Star } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { Field, FormError } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useReviewItem } from "@/features/shop/api";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

const LABELS = ["", "Muy malo", "Malo", "Regular", "Bueno", "Excelente"];

/** Estrellas como grupo de radio: flechas para cambiar, como cualquier radio nativo. */
export function StarInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  function onKey(e: KeyboardEvent) {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      onChange(Math.min(5, (value || 0) + 1));
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      onChange(Math.max(1, (value || 2) - 1));
    }
  }
  return (
    <div className="flex items-center gap-3">
      <div
        role="radiogroup"
        aria-label="Calificación"
        className="flex"
        onMouseLeave={() => setHover(0)}
        onKeyDown={onKey}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} ${n === 1 ? "estrella" : "estrellas"}: ${LABELS[n]}`}
            tabIndex={value ? (value === n ? 0 : -1) : n === 1 ? 0 : -1}
            onClick={() => onChange(n)}
            onMouseEnter={() => setHover(n)}
            className="cursor-pointer rounded-md p-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Star
              className={cn(
                "size-8 transition-[color,transform] duration-150",
                n <= shown ? "scale-105 fill-highlight text-highlight" : "text-border",
              )}
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
      <span className="text-sm font-medium text-muted-foreground" aria-live="polite">
        {LABELS[shown]}
      </span>
    </div>
  );
}

export function ReviewDialog({
  open,
  onOpenChange,
  orderCode,
  itemId,
  productTitle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderCode: string;
  itemId: number;
  productTitle: string;
}) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const review = useReviewItem(orderCode);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!rating) {
      setError("Elige de 1 a 5 estrellas.");
      return;
    }
    try {
      await review.mutateAsync({ itemId, rating, comment: comment.trim() || undefined });
      toast.success("¡Gracias por tu opinión!");
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>¿Qué te pareció?</DialogTitle>
          <DialogDescription>
            «{productTitle}». Tu opinión ayuda a otros compradores.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <FormError message={error} />
          <StarInput
            value={rating}
            onChange={(v) => {
              setRating(v);
              setError(null);
            }}
          />
          <Field label="Comentario" optional counter={{ value: comment.length, max: 800 }}>
            <Textarea
              rows={3}
              maxLength={800}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Ej.: Llegó bien empacado y funciona perfecto."
            />
          </Field>
          <p className="text-xs text-muted-foreground">
            Se publica con tu nombre visible y la inicial de tu apellido. No se puede editar.
          </p>
          <DialogFooter>
            <Button type="submit" disabled={review.isPending}>
              {review.isPending ? <Spinner label="Enviando" /> : null}
              Publicar opinión
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
