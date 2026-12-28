import { CheckCircle2, Eye, Lock } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";

import { EmptyState, ErrorState, FullPageSpinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  useCreateListing,
  useListingAction,
  useMyListing,
  useUpdateListing,
} from "@/features/listings/api";
import { ListingCard } from "@/features/listings/components/ListingCard";
import { ownerToCard } from "@/features/listings/owner-card";
import { StepCategory } from "@/features/listings/wizard/StepCategory";
import { StepDetails } from "@/features/listings/wizard/StepDetails";
import { Stepper } from "@/features/listings/wizard/Stepper";
import { StepPhotos } from "@/features/listings/wizard/StepPhotos";
import { StepPrice } from "@/features/listings/wizard/StepPrice";
import { StepReview } from "@/features/listings/wizard/StepReview";
import { isStepComplete, type StepId } from "@/features/listings/wizard/steps";
import { ApiError, errorMessage } from "@/lib/api";
import { editListingPath, listingPath } from "@/lib/paths";
import type { ListingUpdate, OwnerListing } from "@/types";
import NotFoundPage from "@/pages/NotFoundPage";

const EDITABLE = new Set(["draft", "active", "paused", "expired"]);

function PublishedState({ listing }: { listing: OwnerListing }) {
  return (
    <div className="container-page py-12 md:py-20">
      <title>¡Publicado! · Ecológica</title>
      <div className="mx-auto max-w-lg rounded-xl border bg-card p-8 text-center shadow-(--shadow-card) sm:p-10">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-secondary">
          <CheckCircle2 className="size-9 text-primary" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-3xl font-bold">¡Tu publicación está activa!</h1>
        <p className="mt-2 text-muted-foreground">
          Ya aparece en las búsquedas. Te avisaremos cuando alguien te escriba.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild size="lg">
            <Link to={listingPath(listing)}>Ver publicación</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/mis-publicaciones">Mis publicaciones</Link>
          </Button>
        </div>
        <Button asChild variant="link" className="mt-3">
          <Link to="/vender" reloadDocument>
            Publicar otro aparato
          </Link>
        </Button>
      </div>
    </div>
  );
}

export default function SellPage() {
  const { id } = useParams();
  const parsedId = id ? Number(id) : null;
  const listingId = parsedId && Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const query = useMyListing(listingId);
  const listing = query.data;
  const create = useCreateListing();
  const update = useUpdateListing(listingId ?? 0);
  const action = useListingAction();

  const [serverError, setServerError] = useState<string | null>(null);
  const [serverFields, setServerFields] = useState<Record<string, string>>({});
  const [published, setPublished] = useState(false);

  const rawStep = Number(params.get("paso"));
  const step = (listingId ? (rawStep >= 1 && rawStep <= 5 ? rawStep : 2) : 1) as StepId;

  if (id && !listingId) return <NotFoundPage />;
  if (listingId && query.isPending) return <FullPageSpinner />;
  if (listingId && query.isError) {
    if (query.error instanceof ApiError && query.error.status === 404) return <NotFoundPage />;
    return (
      <div className="container-page py-12">
        <ErrorState onRetry={() => query.refetch()} />
      </div>
    );
  }
  if (published && listing) return <PublishedState listing={listing} />;
  if (listing && !EDITABLE.has(listing.status)) {
    return (
      <div className="container-page py-12">
        <EmptyState
          icon={Lock}
          title="Esta publicación ya no se puede editar"
          description="Las publicaciones reservadas, vendidas u ocultas por moderación no se pueden modificar."
          action={
            <Button asChild>
              <Link to="/mis-publicaciones">Ir a mis publicaciones</Link>
            </Button>
          }
        />
      </div>
    );
  }

  function goTo(next: StepId) {
    setServerError(null);
    setServerFields({});
    setParams({ paso: String(next) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleError(err: unknown) {
    if (err instanceof ApiError && Object.keys(err.fields).length) {
      setServerFields(err.fields);
      setServerError(err.message || "Revisa los campos marcados.");
    } else {
      setServerFields({});
      setServerError(errorMessage(err));
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveCategory(values: { category_id: number; title: string }) {
    setServerError(null);
    try {
      if (!listing) {
        const created = await create.mutateAsync(values);
        navigate(editListingPath(created.id, 2), { replace: true });
        return;
      }
      const body: ListingUpdate = { title: values.title };
      if (listing.status === "draft" && values.category_id !== listing.category_id) {
        body.category_id = values.category_id;
      }
      await update.mutateAsync(body);
      goTo(2);
    } catch (err) {
      handleError(err);
    }
  }

  async function save(changes: ListingUpdate, next: StepId) {
    setServerError(null);
    try {
      await update.mutateAsync(changes);
      goTo(next);
    } catch (err) {
      handleError(err);
    }
  }

  async function publish() {
    if (!listing) return;
    if (listing.status !== "draft") {
      toast.success("Cambios guardados");
      navigate("/mis-publicaciones");
      return;
    }
    try {
      await action.mutateAsync({ id: listing.id, action: "publish" });
      setPublished(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      handleError(err);
    }
  }

  const pending = create.isPending || update.isPending || action.isPending;
  const isEditing = listing && listing.status !== "draft";

  return (
    <div className="container-page py-6 md:py-10">
      <title>{isEditing ? "Editar publicación · Ecológica" : "Vender · Ecológica"}</title>
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl font-bold md:text-3xl">
          {isEditing ? "Editar publicación" : "Publica tu aparato"}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {isEditing
            ? "Los cambios se guardan en cada paso."
            : "Es gratis. Guardamos tu borrador en cada paso para que lo termines cuando quieras."}
        </p>
      </div>

      <div className="mb-6">
        <Stepper
          current={step}
          canNavigate={Boolean(listing)}
          completed={(s) => isStepComplete(listing, s)}
          onSelect={goTo}
        />
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-xl border bg-card p-5 shadow-(--shadow-card) sm:p-7">
          {step === 1 ? (
            <StepCategory
              key={`1-${listing?.id ?? "new"}`}
              listing={listing}
              onSubmit={saveCategory}
              pending={pending}
              serverError={serverError}
            />
          ) : null}
          {listing && step === 2 ? (
            <StepDetails
              key="2"
              listing={listing}
              onSubmit={(c) => save(c, 3)}
              onBack={() => goTo(1)}
              pending={pending}
              serverError={serverError}
              serverFields={serverFields}
            />
          ) : null}
          {listing && step === 3 ? (
            <StepPhotos key="3" listing={listing} onNext={() => goTo(4)} onBack={() => goTo(2)} />
          ) : null}
          {listing && step === 4 ? (
            <StepPrice
              key="4"
              listing={listing}
              onSubmit={(c) => save(c, 5)}
              onBack={() => goTo(3)}
              pending={pending}
              serverError={serverError}
              serverFields={serverFields}
            />
          ) : null}
          {listing && step === 5 ? (
            <StepReview
              key="5"
              listing={listing}
              onEdit={goTo}
              onPublish={publish}
              onBack={() => goTo(4)}
              pending={pending}
            />
          ) : null}
        </div>

        <aside className="hidden lg:sticky lg:top-24 lg:block" aria-label="Vista previa">
          <p className="mb-3 flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Eye className="size-4" aria-hidden="true" /> Así se verá tu publicación
          </p>
          {listing ? (
            <ListingCard listing={ownerToCard(listing)} href={null} />
          ) : (
            <div className="rounded-lg border border-dashed bg-card/60 p-6 text-center text-sm text-muted-foreground">
              Elige la categoría y escribe un título para ver la vista previa.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
