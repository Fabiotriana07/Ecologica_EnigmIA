import { Camera } from "lucide-react";
import { useState, type FormEvent } from "react";

import { ImageUploader } from "@/features/listings/wizard/ImageUploader";
import { StepFooter } from "@/features/listings/wizard/StepFooter";
import type { OwnerListing } from "@/types";

const TIPS = [
  "De frente y completo, con buena luz.",
  "La placa o etiqueta con la marca y el modelo.",
  "Funcionando: encendido, con la pantalla prendida o el tambor girando.",
  "Los detalles, golpes o rayones, sin esconderlos.",
];

export function StepPhotos({
  listing,
  onNext,
  onBack,
}: {
  listing: OwnerListing;
  onNext: () => void;
  onBack: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (uploading) {
      setError("Espera a que terminen de subir las fotos.");
      return;
    }
    if (!listing.images.length) {
      setError("Agrega al menos una foto.");
      return;
    }
    setError(null);
    onNext();
  }

  return (
    <form onSubmit={submit} noValidate>
      <h2 className="font-sans text-lg font-semibold tracking-normal">Fotos</h2>
      <p className="mt-0.5 mb-4 text-sm text-muted-foreground">
        Sube entre 1 y 10. Con 4 o más fotos tu publicación genera mucha más confianza.
      </p>
      <ImageUploader listing={listing} invalid={Boolean(error)} onUploadingChange={setUploading} />
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}

      <div className="mt-6 rounded-lg border bg-muted/50 p-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Camera className="size-4 text-primary" aria-hidden="true" />
          Fotos que ayudan a vender
        </p>
        <ul className="mt-2 grid gap-1.5 text-sm text-muted-foreground sm:grid-cols-2">
          {TIPS.map((tip) => (
            <li key={tip} className="flex gap-2">
              <span
                aria-hidden="true"
                className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60"
              />
              {tip}
            </li>
          ))}
        </ul>
      </div>

      <StepFooter
        onBack={onBack}
        nextDisabled={uploading}
        nextLabel={uploading ? "Subiendo fotos…" : "Siguiente"}
      />
    </form>
  );
}
