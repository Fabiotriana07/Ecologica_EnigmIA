import { MessageCircle } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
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
import { useAuth } from "@/features/auth/auth-context";
import { useStartConversation } from "@/features/chat/api";
import { QuickReplies } from "@/features/chat/components/Composer";
import { errorMessage } from "@/lib/api";

/** Botón que abre una conversación con el equipo; sin sesión, lleva a ingresar y vuelve. */
export function AskStoreDialog({
  productId,
  orderCode,
  about,
  trigger,
}: {
  productId?: number;
  orderCode?: string;
  /** Texto corto para el subtítulo («sobre la nevera…», «sobre tu pedido…»). */
  about?: string;
  trigger: (open: () => void) => ReactNode;
}) {
  const { status } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const start = useStartConversation();

  function openDialog() {
    if (status !== "authenticated") {
      navigate(`/ingresar?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    setOpen(true);
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const message = text.trim();
    if (!message) return;
    setError(null);
    try {
      const conv = await start.mutateAsync({
        product_id: productId,
        order_code: orderCode,
        message,
      });
      setOpen(false);
      setText("");
      toast.success("Mensaje enviado", { description: "Te avisamos cuando te respondamos." });
      navigate(`/mensajes/${conv.id}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <>
      {trigger(openDialog)}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle className="size-5 text-primary" aria-hidden="true" /> Escríbenos
            </DialogTitle>
            <DialogDescription>
              {about ? `${about}. ` : ""}Te respondemos por aquí, normalmente el mismo día.
            </DialogDescription>
          </DialogHeader>
          {!orderCode ? <QuickReplies onPick={setText} /> : null}
          <form onSubmit={send} className="space-y-4">
            <FormError message={error} />
            <Field label="Tu mensaje" counter={{ value: text.length, max: 2000 }}>
              <Textarea
                rows={4}
                maxLength={2000}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <DialogFooter>
              <Button type="submit" size="lg" disabled={!text.trim() || start.isPending}>
                {start.isPending ? <Spinner label="Enviando" /> : null}
                Enviar mensaje
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
