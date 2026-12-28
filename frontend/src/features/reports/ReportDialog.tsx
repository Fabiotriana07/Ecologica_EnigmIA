import { Flag } from "lucide-react";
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
import { api, errorMessage } from "@/lib/api";
import { REPORT_REASON_LABELS, type ReportReason } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type ReportTarget = "listing" | "user" | "message" | "review";

const TITLES: Record<ReportTarget, string> = {
  listing: "Reportar publicación",
  user: "Reportar perfil",
  message: "Reportar mensaje",
  review: "Reportar reseña",
};

/**
 * Discreet "Reportar" trigger. Anonymous visitors are sent to login and come back here;
 * the dialog itself only mounts once someone can actually submit it.
 */
export function ReportButton({
  targetType,
  targetId,
  targetLabel,
  label,
  className,
}: {
  targetType: ReportTarget;
  targetId: number;
  targetLabel?: ReactNode;
  label?: string;
  className?: string;
}) {
  const { status } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  function onClick() {
    if (status !== "authenticated") {
      const next = `${location.pathname}${location.search}`;
      navigate(`/ingresar?next=${encodeURIComponent(next)}`);
      return;
    }
    setOpen(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
          className,
        )}
      >
        <Flag className="size-4" aria-hidden="true" /> {label ?? TITLES[targetType]}
      </button>
      {open ? (
        <ReportDialog
          open={open}
          onOpenChange={setOpen}
          targetType={targetType}
          targetId={targetId}
          targetLabel={targetLabel}
        />
      ) : null}
    </>
  );
}

export function ReportDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  targetLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: ReportTarget;
  targetId: number;
  targetLabel?: ReactNode;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason) {
      setError("Elige un motivo.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api("/reports", {
        method: "POST",
        body: {
          target_type: targetType,
          target_id: targetId,
          reason,
          details: details.trim() || null,
        },
      });
      toast.success("Gracias por avisarnos", { description: "Nuestro equipo lo revisará pronto." });
      onOpenChange(false);
      setReason(null);
      setDetails("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Flag className="size-5 text-destructive" aria-hidden="true" /> {TITLES[targetType]}
          </DialogTitle>
          <DialogDescription>
            {targetLabel ? <>Sobre {targetLabel}. </> : null}Tu reporte es confidencial.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormError message={error} />
          <fieldset>
            <legend className="mb-2 text-sm font-medium">¿Qué está pasando?</legend>
            <div role="radiogroup" className="grid gap-2">
              {(Object.keys(REPORT_REASON_LABELS) as ReportReason[]).map((key) => (
                <label
                  key={key}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                    reason === key
                      ? "border-primary bg-secondary/60 font-medium"
                      : "hover:bg-muted/60",
                  )}
                >
                  <input
                    type="radio"
                    name="reason"
                    value={key}
                    checked={reason === key}
                    onChange={() => setReason(key)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0 rounded-full border-2",
                      reason === key
                        ? "border-primary bg-primary shadow-[inset_0_0_0_2px_var(--card)]"
                        : "border-border",
                    )}
                  />
                  {REPORT_REASON_LABELS[key]}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Detalles" optional counter={{ value: details.length, max: 1000 }}>
            <Textarea
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Cuéntanos qué viste. Nos ayuda a decidir más rápido."
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? <Spinner label="Enviando" /> : null}
              Enviar reporte
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
