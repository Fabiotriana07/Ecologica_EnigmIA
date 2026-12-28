import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";

import { Field, FormError, PasswordChecklist, PasswordInput } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRegister } from "@/features/auth/api";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { safeNext } from "@/lib/utils";
import { passwordRules, registerSchema, type RegisterValues } from "@/features/auth/schemas";
import { applyFieldErrors, errorMessage } from "@/lib/api";

export default function RegisterPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = params.get("next");
  const registerUser = useRegister();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: "", email: "", password: "" },
  });
  const { errors } = form.formState;
  const password = useWatch({ control: form.control, name: "password" }) ?? "";

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await registerUser.mutateAsync(values);
      toast.success("¡Listo! Tu cuenta está creada", {
        description: "Te enviamos un correo para confirmar tu dirección.",
      });
      navigate(safeNext(next), { replace: true });
    } catch (err) {
      if (!applyFieldErrors(err, form.setError)) setFormError(errorMessage(err));
    }
  });

  const loginHref = next ? `/ingresar?next=${encodeURIComponent(next)}` : "/ingresar";

  return (
    <AuthShell
      title="Crea tu cuenta"
      description="Es gratis. Compra y vende electrodomésticos de segunda mano cerca de ti."
      footer={
        <>
          ¿Ya tienes cuenta?{" "}
          <Link to={loginHref} className="font-semibold text-primary hover:underline">
            Ingresa
          </Link>
        </>
      }
    >
      <title>Crear cuenta · Ecológica</title>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError message={formError} />
        <Field label="Nombre completo" error={errors.full_name?.message}>
          <Input
            autoComplete="name"
            placeholder="Ana María Restrepo"
            {...form.register("full_name")}
          />
        </Field>
        <Field label="Correo" error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="tucorreo@ejemplo.com"
            {...form.register("email")}
          />
        </Field>
        <div className="space-y-2.5">
          <Field label="Contraseña" error={errors.password?.message}>
            <PasswordInput autoComplete="new-password" {...form.register("password")} />
          </Field>
          <PasswordChecklist value={password} rules={passwordRules} />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={registerUser.isPending}>
          {registerUser.isPending ? <Spinner label="Creando cuenta" /> : null}
          Crear cuenta
        </Button>
        <p className="text-xs text-pretty text-muted-foreground">
          Al crear tu cuenta aceptas los{" "}
          <Link to="/terminos" className="underline hover:text-foreground">
            Términos y condiciones
          </Link>{" "}
          y la{" "}
          <Link to="/privacidad" className="underline hover:text-foreground">
            Política de privacidad
          </Link>
          .
        </p>
      </form>
    </AuthShell>
  );
}
