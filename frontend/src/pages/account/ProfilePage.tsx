import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { AccountSection } from "@/app/layouts/AccountLayout";
import { Field, FormError } from "@/components/common/Field";
import { Spinner } from "@/components/common/States";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUpdateProfile } from "@/features/auth/api";
import { AvatarUploader } from "@/features/profile/AvatarUploader";
import { useAuth } from "@/features/auth/auth-context";
import { profileSchema, type ProfileValues } from "@/features/auth/schemas";
import { applyFieldErrors, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";

function formatPhoneForInput(phone: string | null | undefined): string {
  if (!phone) return "";
  const local = phone.startsWith("+57") ? phone.slice(3) : phone;
  return local.length === 10
    ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`
    : local;
}

export default function ProfilePage() {
  const { user } = useAuth();
  const update = useUpdateProfile();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    values: {
      full_name: user?.full_name ?? "",
      display_name: user?.display_name ?? "",
      phone: formatPhoneForInput(user?.phone),
    },
  });
  const { errors, isDirty } = form.formState;

  if (!user) return null;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await update.mutateAsync({
        full_name: values.full_name,
        display_name: values.display_name,
        phone: values.phone ? values.phone : null,
      });
      toast.success("Perfil actualizado");
    } catch (err) {
      if (!applyFieldErrors(err, form.setError)) setFormError(errorMessage(err));
    }
  });

  return (
    <div className="space-y-6">
      <title>Mi perfil · Ecológica</title>
      <AccountSection
        title="Tu cuenta"
        description="Tu foto y tu nombre aparecen en tus mensajes con la tienda."
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <UserAvatar name={user.display_name} src={user.avatar_url} className="size-20 text-xl" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold">{user.display_name}</p>
            <p className="text-sm text-muted-foreground">
              En Ecológica desde {formatDate(user.created_at, { day: undefined })}
            </p>
          </div>
          <AvatarUploader hasAvatar={Boolean(user.avatar_url)} />
        </div>
      </AccountSection>

      <AccountSection
        title="Datos personales"
        description="Usamos estos datos para tus pedidos y para contactarte sobre ellos."
      >
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError message={formError} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Nombre completo" error={errors.full_name?.message}>
              <Input autoComplete="name" {...form.register("full_name")} />
            </Field>
            <Field
              label="Cómo te llamamos"
              error={errors.display_name?.message}
              description="Aparece en tus mensajes y, con la inicial del apellido, en tus opiniones."
            >
              <Input autoComplete="nickname" {...form.register("display_name")} />
            </Field>
          </div>
          <Field label="Correo" description="Para cambiar tu correo, escríbenos.">
            <Input value={user.email} disabled readOnly />
          </Field>
          <Field
            label="Celular"
            optional
            error={errors.phone?.message}
            description="Lo proponemos al crear una dirección de entrega."
          >
            <Input
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="300 123 4567"
              {...form.register("phone")}
            />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" disabled={!isDirty || update.isPending}>
              {update.isPending ? <Spinner label="Guardando" /> : null}
              Guardar cambios
            </Button>
          </div>
        </form>
      </AccountSection>
    </div>
  );
}
