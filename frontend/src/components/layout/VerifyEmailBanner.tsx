import { MailWarning } from "lucide-react";
import { toast } from "sonner";

import { Spinner } from "@/components/common/States";
import { useResendVerification } from "@/features/auth/api";
import { useAuth } from "@/features/auth/auth-context";
import { errorMessage } from "@/lib/api";

export function VerifyEmailBanner() {
  const { status, user } = useAuth();
  const resend = useResendVerification();

  if (status !== "authenticated" || !user || user.email_verified) return null;

  return (
    <div className="border-b border-highlight/30 bg-highlight/12">
      <div className="container-page flex flex-col gap-2 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-foreground sm:items-center">
          <MailWarning className="mt-0.5 size-4 shrink-0 text-warning sm:mt-0" aria-hidden="true" />
          <span>
            Confirma tu correo <strong className="font-semibold">{user.email}</strong> para publicar
            y conversar.
          </span>
        </p>
        <button
          type="button"
          disabled={resend.isPending || resend.isSuccess}
          onClick={async () => {
            try {
              await resend.mutateAsync();
              toast.success("Te enviamos un correo nuevo", {
                description: "Revisa también la carpeta de spam.",
              });
            } catch (err) {
              toast.error(errorMessage(err));
            }
          }}
          className="inline-flex cursor-pointer items-center gap-2 self-start font-semibold text-primary hover:underline disabled:cursor-default disabled:no-underline disabled:opacity-70 sm:self-auto"
        >
          {resend.isPending ? <Spinner className="[&_svg]:size-4" label="Enviando" /> : null}
          {resend.isSuccess ? "Correo enviado" : "Reenviar correo"}
        </button>
      </div>
    </div>
  );
}
