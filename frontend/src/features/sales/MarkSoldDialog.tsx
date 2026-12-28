import { CheckCircle2, Store } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Field, FormError } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import { UserAvatar } from "@/components/common/UserAvatar";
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
import { useInterested } from "@/features/chat/api";
import { useMarkSold } from "@/features/sales/api";
import { ApiError, errorMessage } from "@/lib/api";
import { formatRelative, formatThousands, parseDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

const OUTSIDE = "outside";

export function MarkSoldDialog({
  open,
  onOpenChange,
  listingId,
  listingTitle,
  price,
  defaultBuyerId,
  onSold,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listingId: number;
  listingTitle: string;
  price: number | null;
  defaultBuyerId?: number;
  onSold?: () => void;
}) {
  const interested = useInterested(open ? listingId : null);
  const markSold = useMarkSold();
  const [choice, setChoice] = useState<string | null>(
    defaultBuyerId ? String(defaultBuyerId) : null,
  );
  const [amount, setAmount] = useState<number | null>(price);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!choice) {
      setError("Elige a quién se lo vendiste.");
      return;
    }
    if (!amount || amount < 1000) {
      setError("Escribe el precio final (mínimo $ 1.000).");
      return;
    }
    setError(null);
    try {
      await markSold.mutateAsync({
        listingId,
        buyerId: choice === OUTSIDE ? null : Number(choice),
        finalPrice: amount,
      });
      setDone(true);
      onSold?.();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? (err.fields.buyer_id ?? err.fields.final_price ?? err.message)
          : errorMessage(err),
      );
    }
  }

  function close(next: boolean) {
    onOpenChange(next);
    if (!next && done) {
      toast.success("¡Felicitaciones por la venta!");
      setDone(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        {done ? (
          <div className="py-4 text-center">
            <CheckCircle2 className="mx-auto size-12 text-primary" aria-hidden="true" />
            <DialogTitle className="mt-3 text-xl">¡Venta registrada!</DialogTitle>
            <DialogDescription className="mt-2">
              {choice === OUTSIDE
                ? "Gracias por darle una segunda vida a este aparato."
                : "Ya pueden calificarse. Encuentra la venta en Mi cuenta › Ventas."}
            </DialogDescription>
            <Button className="mt-5" onClick={() => close(false)}>
              Listo
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Store className="size-5 text-primary" aria-hidden="true" /> Marcar como vendida
              </DialogTitle>
              <DialogDescription>
                «{listingTitle}». Esta acción no se puede deshacer.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="space-y-5">
              <FormError message={error} />
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-medium">¿A quién se lo vendiste?</legend>
                {interested.isPending ? (
                  <div className="flex justify-center py-4 text-primary">
                    <Spinner />
                  </div>
                ) : (
                  <div role="radiogroup" className="max-h-60 space-y-2 overflow-y-auto">
                    {[
                      ...(interested.data ?? []).map((b) => ({
                        value: String(b.user_id),
                        buyer: b,
                      })),
                      { value: OUTSIDE, buyer: null },
                    ].map(({ value, buyer }) => (
                      <label
                        key={value}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                          choice === value ? "border-primary bg-secondary/60" : "hover:bg-muted/60",
                        )}
                      >
                        <input
                          type="radio"
                          name="buyer"
                          value={value}
                          checked={choice === value}
                          onChange={() => setChoice(value)}
                          className="sr-only"
                        />
                        {buyer ? (
                          <>
                            <UserAvatar
                              name={buyer.display_name}
                              src={buyer.avatar_url}
                              className="size-9"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold">
                                {buyer.display_name}
                              </span>
                              <span className="block text-xs text-muted-foreground">
                                Último mensaje {formatRelative(buyer.last_message_at)}
                              </span>
                            </span>
                          </>
                        ) : (
                          <span className="flex-1 text-sm">
                            <span className="block font-semibold">
                              Lo vendí por fuera de Ecológica
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              No habrá reseñas para esta venta.
                            </span>
                          </span>
                        )}
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-4 shrink-0 rounded-full border-2",
                            choice === value
                              ? "border-primary bg-primary shadow-[inset_0_0_0_2px_var(--card)]"
                              : "border-border",
                          )}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>
              <Field label="Precio final">
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-semibold text-muted-foreground">
                    $
                  </span>
                  <Input
                    inputMode="numeric"
                    value={formatThousands(amount)}
                    onChange={(e) => setAmount(parseDigits(e.target.value))}
                    className="pl-8 font-semibold tabular"
                  />
                </div>
              </Field>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => close(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={markSold.isPending}>
                  {markSold.isPending ? <Spinner label="Guardando" /> : null}
                  Confirmar venta
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
