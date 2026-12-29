import { zodResolver } from "@hookform/resolvers/zod";
import { LogOut, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useNavigate } from "react-router";
import { toast } from "sonner";

import { AccountSection } from "@/app/layouts/AccountLayout";
import { Field, FormError, PasswordChecklist, PasswordInput } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useChangePassword, useDeleteAccount, useLogoutAll } from "@/features/auth/api";
import {
  changePasswordSchema,
  passwordRules,
  type ChangePasswordValues,
} from "@/features/auth/schemas";
import { applyFieldErrors, errorMessage } from "@/lib/api";

function ChangePasswordForm() {
  const change = useChangePassword();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current_password: "", new_password: "", confirm: "" },
  });
  const { errors } = form.formState;
  const password = useWatch({ control: form.control, name: "new_password" }) ?? "";

  const onSubmit = form.handleSubmit(async ({ current_password, new_password }) => {
    setFormError(null);
    try {
      await change.mutateAsync({ current_password, new_password });
      form.reset();
      toast.success("Contraseña actualizada", {
        description: "Cerramos tu sesión en los demás dispositivos.",
      });
    } catch (err) {
      if (!applyFieldErrors(err, form.setError)) setFormError(errorMessage(err));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-md space-y-5">
      <FormError message={formError} />
      <Field label="Contraseña actual" error={errors.current_password?.message}>
        <PasswordInput autoComplete="current-password" {...form.register("current_password")} />
      </Field>
      <div className="space-y-2.5">
        <Field label="Contraseña nueva" error={errors.new_password?.message}>
          <PasswordInput autoComplete="new-password" {...form.register("new_password")} />
        </Field>
        <PasswordChecklist value={password} rules={passwordRules} />
      </div>
      <Field label="Repite la contraseña nueva" error={errors.confirm?.message}>
        <PasswordInput autoComplete="new-password" {...form.register("confirm")} />
      </Field>
      <Button type="submit" disabled={change.isPending}>
        {change.isPending ? <Spinner label="Guardando" /> : null}
        Cambiar contraseña
      </Button>
    </form>
  );
}

function DeleteAccountDialog() {
  const remove = useDeleteAccount();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onConfirm() {
    setError(null);
    try {
      await remove.mutateAsync(password);
      toast.success("Eliminamos tu cuenta", {
        description: "Gracias por darles otra vida a tus cosas.",
      });
      navigate("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <AlertDialog onOpenChange={(open) => (open ? null : (setPassword(""), setError(null)))}>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          className="border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive"
        >
          <Trash2 aria-hidden="true" />
          Eliminar mi cuenta
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar tu cuenta?</AlertDialogTitle>
          <AlertDialogDescription>
            Borraremos tus datos personales y tus direcciones, y cancelaremos los pedidos que sigan
            sin pagar. Tus compras y reseñas se conservan de forma anónima. Esta acción no se puede
            deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field label="Escribe tu contraseña para confirmar" error={error ?? undefined}>
          <PasswordInput
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={!password || remove.isPending}
          >
            {remove.isPending ? <Spinner label="Eliminando" /> : null}
            Eliminar definitivamente
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function SecurityPage() {
  const logoutAll = useLogoutAll();
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <title>Seguridad · Ecológica</title>
      <AccountSection
        title="Contraseña"
        description="Al cambiarla, cerramos tu sesión en los demás dispositivos."
      >
        <ChangePasswordForm />
      </AccountSection>

      <AccountSection
        title="Sesiones"
        description="¿Iniciaste sesión en un equipo que no es tuyo? Ciérrala en todos lados."
      >
        <Button
          variant="outline"
          disabled={logoutAll.isPending}
          onClick={async () => {
            try {
              await logoutAll.mutateAsync();
              toast.success("Cerramos tu sesión en todos los dispositivos");
              navigate("/ingresar", { replace: true });
            } catch (err) {
              toast.error(errorMessage(err));
            }
          }}
        >
          {logoutAll.isPending ? <Spinner label="Cerrando" /> : <LogOut aria-hidden="true" />}
          Cerrar sesión en todos los dispositivos
        </Button>
      </AccountSection>

      <AccountSection
        title="Eliminar cuenta"
        description="Borra tus datos personales de Ecológica."
      >
        <DeleteAccountDialog />
      </AccountSection>
    </div>
  );
}
