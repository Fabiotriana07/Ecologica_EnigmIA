import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router";

import { Field, FormError } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useForgotPassword } from "@/features/auth/api";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { forgotSchema, type ForgotValues } from "@/features/auth/schemas";
import { errorMessage } from "@/lib/api";

export default function ForgotPasswordPage() {
  const forgot = useForgotPassword();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setFormError(null);
    try {
      await forgot.mutateAsync(email);
      setSentTo(email);
    } catch (err) {
      setFormError(errorMessage(err));
    }
  });

  return (
    <AuthShell
      title="Recupera tu contraseña"
      description="Escribe el correo de tu cuenta y te enviamos un enlace para crear una nueva."
      footer={
        <Link to="/ingresar" className="font-semibold text-primary hover:underline">
          Volver a ingresar
        </Link>
      }
    >
      <title>Recuperar contraseña · Ecológica</title>
      {sentTo ? (
        <div className="rounded-lg border bg-secondary/60 p-5" role="status">
          <MailCheck className="size-6 text-primary" aria-hidden="true" />
          <p className="mt-3 font-semibold">Revisa tu correo</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Si <strong className="text-foreground">{sentTo}</strong> está registrado, te enviamos un
            enlace. Vence en 1 hora. Revisa también la carpeta de spam.
          </p>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError message={formError} />
          <Field label="Correo" error={form.formState.errors.email?.message}>
            <Input
              type="email"
              autoComplete="email"
              inputMode="email"
              {...form.register("email")}
            />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={forgot.isPending}>
            {forgot.isPending ? <Spinner label="Enviando" /> : null}
            Enviar enlace
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
