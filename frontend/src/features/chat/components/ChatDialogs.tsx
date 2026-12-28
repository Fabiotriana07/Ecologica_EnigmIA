import { HandCoins, MessageCircle, ShieldCheck } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { QuickReplies } from "@/features/chat/components/Composer";
import { useCreateOffer, useStartConversation } from "@/features/chat/api";
import { ApiError, errorMessage } from "@/lib/api";
import { SAFETY_NOTICE } from "@/lib/constants";
import { formatPrice, formatThousands, parseDigits } from "@/lib/format";

export function ContactDialog({
  listingId,
  listingTitle,
  trigger,
}: {
  listingId: number;
  listingTitle: string;
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("Hola, ¿sigue disponible?");
  const start = useStartConversation();
  const navigate = useNavigate();

  async function send(body: string) {
    try {
      const conv = await start.mutateAsync({ listing_id: listingId, message: body.trim() });
      setOpen(false);
      navigate(`/mensajes/${conv.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageCircle className="size-5 text-primary" aria-hidden="true" /> Escribir al
            vendedor
          </DialogTitle>
          <DialogDescription>Sobre «{listingTitle}»</DialogDescription>
        </DialogHeader>
        <QuickReplies onPick={setText} />
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (text.trim()) void send(text);
          }}
          className="space-y-4"
        >
          <Field label="Tu mensaje" counter={{ value: text.length, max: 2000 }}>
            <Textarea
              rows={4}
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <p className="flex items-start gap-2 rounded-lg bg-secondary/70 px-3 py-2.5 text-xs text-secondary-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {SAFETY_NOTICE}
          </p>
          <DialogFooter>
            <Button
              type="submit"
              size="lg"
              disabled={!text.trim() || start.isPending}
              className="w-full sm:w-auto"
            >
              {start.isPending ? <Spinner label="Enviando" /> : null}
              Enviar mensaje
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function OfferDialog({
  listingId,
  price,
  minOffer,
  trigger,
  onDone,
}: {
  listingId: number;
  price: number;
  minOffer: number;
  trigger: ReactNode;
  onDone?: (conversationId: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const create = useCreateOffer();
  const suggestions = [0.9, 0.85, 0.8]
    .map((r) => Math.round((price * r) / 1000) * 1000)
    .filter((v) => v >= minOffer && v < price);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!amount || amount < minOffer) {
      setError(`La oferta mínima es ${formatPrice(minOffer)}.`);
      return;
    }
    if (amount >= price) {
      setError("La oferta debe ser menor al precio publicado.");
      return;
    }
    setError(null);
    try {
      const res = await create.mutateAsync({
        listingId,
        amount,
        message: note.trim() || undefined,
      });
      setOpen(false);
      setAmount(null);
      setNote("");
      toast.success("Enviamos tu oferta", { description: "Tiene 48 horas para responderte." });
      onDone?.(res.conversation_id);
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields.amount ?? err.message) : errorMessage(err));
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HandCoins className="size-5 text-primary" aria-hidden="true" /> Hacer una oferta
          </DialogTitle>
          <DialogDescription>
            Precio publicado:{" "}
            <strong className="text-foreground tabular">{formatPrice(price)}</strong>. El vendedor
            tiene 48 horas para responder.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormError message={error} />
          {suggestions.length ? (
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setAmount(s)}
                  className="cursor-pointer rounded-full border bg-card px-3 py-1.5 text-sm font-medium tabular transition-colors hover:border-primary/40 aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-primary"
                  aria-pressed={amount === s}
                >
                  {formatPrice(s)}
                </button>
              ))}
            </div>
          ) : null}
          <Field label="Tu oferta" description={`Mínimo ${formatPrice(minOffer)}`}>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-lg font-semibold text-muted-foreground">
                $
              </span>
              <Input
                inputMode="numeric"
                value={formatThousands(amount)}
                onChange={(e) => setAmount(parseDigits(e.target.value))}
                className="h-12 pl-8 text-lg font-semibold tabular"
                placeholder={formatThousands(suggestions[0] ?? minOffer)}
              />
            </div>
          </Field>
          <Field label="Mensaje" optional counter={{ value: note.length, max: 500 }}>
            <Textarea
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej.: Lo recojo hoy mismo."
            />
          </Field>
          <DialogFooter>
            <Button
              type="submit"
              size="lg"
              disabled={create.isPending}
              className="w-full sm:w-auto"
            >
              {create.isPending ? <Spinner label="Enviando" /> : null}
              Enviar oferta
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
