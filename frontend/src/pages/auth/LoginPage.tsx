import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";

import { Field, FormError, PasswordInput } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLogin } from "@/features/auth/api";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { safeNext } from "@/lib/utils";
import { loginSchema, type LoginValues } from "@/features/auth/schemas";
import { applyFieldErrors, errorMessage } from "@/lib/api";

export default function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = params.get("next");
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await login.mutateAsync(values);
      navigate(safeNext(next), { replace: true });
    } catch (err) {
      if (!applyFieldErrors(err, form.setError)) setFormError(errorMessage(err));
    }
  });

  const registerHref = next ? `/registro?next=${encodeURIComponent(next)}` : "/registro";

  return (
    <AuthShell
      title="Te damos la bienvenida"
      description="Ingresa para publicar, guardar favoritos y conversar con vendedores."
      footer={
        <>
          ¿No tienes cuenta?{" "}
          <Link to={registerHref} className="font-semibold text-primary hover:underline">
            Crea una gratis
          </Link>
        </>
      }
    >
      <title>Ingresar · Ecológica</title>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError message={formError} />
        <Field label="Correo" error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="tucorreo@ejemplo.com"
            {...form.register("email")}
          />
        </Field>
        <Field label="Contraseña" error={errors.password?.message}>
          <PasswordInput autoComplete="current-password" {...form.register("password")} />
        </Field>
        <div className="-mt-1 text-right">
          <Link to="/recuperar" className="text-sm font-medium text-primary hover:underline">
            ¿Olvidaste tu contraseña?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={login.isPending}>
          {login.isPending ? <Spinner label="Ingresando" /> : null}
          Ingresar
        </Button>
      </form>
    </AuthShell>
  );
}
