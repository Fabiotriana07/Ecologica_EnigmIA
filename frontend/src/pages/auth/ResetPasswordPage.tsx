import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";

import { Field, FormError, PasswordChecklist, PasswordInput } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { useResetPassword } from "@/features/auth/api";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { passwordRules, resetSchema, type ResetValues } from "@/features/auth/schemas";
import { applyFieldErrors, errorMessage } from "@/lib/api";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const reset = useResetPassword();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { new_password: "", confirm: "" },
  });
  const password = useWatch({ control: form.control, name: "new_password" }) ?? "";

  const onSubmit = form.handleSubmit(async ({ new_password }) => {
    setFormError(null);
    try {
      await reset.mutateAsync({ token, new_password });
      toast.success("Contraseña actualizada", { description: "Ya puedes ingresar con la nueva." });
      navigate("/ingresar", { replace: true });
    } catch (err) {
      if (!applyFieldErrors(err, form.setError)) setFormError(errorMessage(err));
    }
  });

  return (
    <AuthShell
      title="Crea una contraseña nueva"
      description="Por seguridad, cerraremos tu sesión en todos los dispositivos."
      footer={
        <Link to="/recuperar" className="font-semibold text-primary hover:underline">
          Pedir otro enlace
        </Link>
      }
    >
      <title>Nueva contraseña · Ecológica</title>
      {!token ? (
        <FormError message="El enlace no es válido. Pide uno nuevo desde «Recuperar contraseña»." />
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError message={formError} />
          <div className="space-y-2.5">
            <Field label="Contraseña nueva" error={form.formState.errors.new_password?.message}>
              <PasswordInput autoComplete="new-password" {...form.register("new_password")} />
            </Field>
            <PasswordChecklist value={password} rules={passwordRules} />
          </div>
          <Field label="Repite la contraseña" error={form.formState.errors.confirm?.message}>
            <PasswordInput autoComplete="new-password" {...form.register("confirm")} />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={reset.isPending}>
            {reset.isPending ? <Spinner label="Guardando" /> : null}
            Guardar contraseña
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
