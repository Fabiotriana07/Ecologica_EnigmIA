import { AlertTriangle, MailWarning, Pencil } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { toast } from "sonner";

import { useResendVerification } from "@/features/auth/api";
import { useAuth } from "@/features/auth/auth-context";
import { findCategory, schemaOf, useCategories } from "@/features/catalog/api";
import { ConditionBadge, FunctionalBadge } from "@/features/listings/components/badges";
import { attributeDisplay } from "@/features/listings/wizard/attributes";
import { StepFooter } from "@/features/listings/wizard/StepFooter";
import { stepForField, type StepId } from "@/features/listings/wizard/steps";
import { errorMessage } from "@/lib/api";
import { DELIVERY_LABELS, type DeliveryOption } from "@/lib/constants";
import { formatPrice } from "@/lib/format";
import type { OwnerListing } from "@/types";

function Section({
  title,
  step,
  onEdit,
  children,
}: {
  title: string;
  step: StepId;
  onEdit: (step: StepId) => void;
  children: ReactNode;
}) {
  return (
    <section className="border-b py-4 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-sans text-sm font-semibold tracking-normal text-muted-foreground uppercase">
          {title}
        </h3>
        <button
          type="button"
          onClick={() => onEdit(step)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-primary hover:bg-secondary"
        >
          <Pencil className="size-3.5" aria-hidden="true" /> Editar
        </button>
      </div>
      <div className="mt-2 text-[15px]">{children}</div>
    </section>
  );
}

export function StepReview({
  listing,
  onEdit,
  onPublish,
  onBack,
  pending,
}: {
  listing: OwnerListing;
  onEdit: (step: StepId) => void;
  onPublish: () => void;
  onBack: () => void;
  pending: boolean;
}) {
  const { user } = useAuth();
  const resend = useResendVerification();
  const { data: tree } = useCategories();
  const found = findCategory(tree, { id: listing.category_id });
  const schema = schemaOf(found?.category);
  const issues = Object.entries(listing.publish_issues ?? {});
  const isDraft = listing.status === "draft";
  const needsVerification = isDraft && user && !user.email_verified;

  function submit(e: FormEvent) {
    e.preventDefault();
    onPublish();
  }

  return (
    <form onSubmit={submit} noValidate>
      <h2 className="font-sans text-lg font-semibold tracking-normal">
        {isDraft ? "Revisa y publica" : "Revisa tus cambios"}
      </h2>

      {issues.length ? (
        <div role="alert" className="mt-4 rounded-lg border border-warning/40 bg-highlight/10 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <AlertTriangle className="size-4 text-warning" aria-hidden="true" />
            Antes de publicar, completa esto:
          </p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {issues.map(([field, message]) => (
              <li key={field} className="flex items-center justify-between gap-3">
                <span>{message}</span>
                <button
                  type="button"
                  className="shrink-0 cursor-pointer font-medium text-primary hover:underline"
                  onClick={() => onEdit(stepForField(field))}
                >
                  Ir a corregir
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {needsVerification ? (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border bg-muted/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm">
            <MailWarning className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            Para publicar, confirma tu correo. Tu borrador queda guardado.
          </p>
          <button
            type="button"
            disabled={resend.isPending || resend.isSuccess}
            onClick={async () => {
              try {
                await resend.mutateAsync();
                toast.success("Te enviamos el correo de confirmación");
              } catch (err) {
                toast.error(errorMessage(err));
              }
            }}
            className="shrink-0 cursor-pointer text-sm font-semibold text-primary hover:underline disabled:opacity-60"
          >
            {resend.isSuccess ? "Correo enviado" : "Reenviar correo"}
          </button>
        </div>
      ) : null}

      <div className="mt-4">
        <Section title="Qué vendes" step={1} onEdit={onEdit}>
          <p className="font-semibold">{listing.title || "Sin título"}</p>
          <p className="text-sm text-muted-foreground">{listing.category.name}</p>
        </Section>
        <Section title="Detalles" step={2} onEdit={onEdit}>
          <div className="flex flex-wrap items-center gap-3">
            <ConditionBadge condition={listing.condition} />
            <FunctionalBadge status={listing.functional_status} />
          </div>
          {listing.fault_description ? (
            <p className="mt-2 text-sm text-muted-foreground">Falla: {listing.fault_description}</p>
          ) : null}
          {schema.fields.length ? (
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              {schema.fields
                .filter((f) => listing.attributes?.[f.key] !== undefined)
                .map((f) => (
                  <div key={f.key} className="contents">
                    <dt className="text-muted-foreground">{f.label}</dt>
                    <dd className="font-medium">
                      {attributeDisplay(f, listing.attributes[f.key])}
                    </dd>
                  </div>
                ))}
            </dl>
          ) : null}
          {listing.description ? (
            <p className="mt-3 line-clamp-4 text-sm whitespace-pre-line text-muted-foreground">
              {listing.description}
            </p>
          ) : null}
        </Section>
        <Section title="Fotos" step={3} onEdit={onEdit}>
          {listing.images.length ? (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {listing.images.map((img, i) => (
                <img
                  key={img.id}
                  src={img.sm}
                  alt={`Foto ${i + 1}`}
                  className="size-16 shrink-0 rounded-md object-cover"
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Sin fotos todavía.</p>
          )}
        </Section>
        <Section title="Precio y entrega" step={4} onEdit={onEdit}>
          <p className="text-xl font-bold tabular">
            {listing.price ? formatPrice(listing.price) : "Sin precio"}
            {listing.is_negotiable ? (
              <span className="ml-2 align-middle text-sm font-medium text-muted-foreground">
                Negociable
              </span>
            ) : null}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {listing.city ? `${listing.city.name}, ${listing.city.department}` : "Sin ciudad"}
            {listing.neighborhood ? ` · ${listing.neighborhood}` : ""}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {(listing.delivery_options as DeliveryOption[])
              .map((d) => DELIVERY_LABELS[d])
              .join(" · ") || "Sin forma de entrega"}
            {listing.warranty_days ? ` · Garantía de ${listing.warranty_days} días` : ""}
          </p>
        </Section>
      </div>

      <StepFooter
        onBack={onBack}
        pending={pending}
        nextDisabled={isDraft && (issues.length > 0 || Boolean(needsVerification))}
        nextLabel={isDraft ? "Publicar ahora" : "Listo"}
      />
    </form>
  );
}
