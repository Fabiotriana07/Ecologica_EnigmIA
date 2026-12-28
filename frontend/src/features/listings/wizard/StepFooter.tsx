import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";

export function StepFooter({
  onBack,
  backLabel = "Atrás",
  nextLabel = "Siguiente",
  pending,
  nextDisabled,
  extra,
}: {
  onBack?: () => void;
  backLabel?: string;
  nextLabel?: string;
  pending?: boolean;
  nextDisabled?: boolean;
  extra?: ReactNode;
}) {
  return (
    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-5 mt-8 flex items-center gap-3 border-t bg-card/95 px-5 py-3.5 backdrop-blur sm:-mx-7 sm:px-7 md:static md:mx-0 md:border-t-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none">
      {onBack ? (
        <Button type="button" variant="ghost" onClick={onBack} disabled={pending}>
          <ArrowLeft aria-hidden="true" />
          {backLabel}
        </Button>
      ) : null}
      <div className="ml-auto flex items-center gap-2">
        {extra}
        <Button type="submit" size="lg" disabled={pending || nextDisabled}>
          {pending ? <Spinner label="Guardando" /> : null}
          {nextLabel}
          {!pending ? <ArrowRight aria-hidden="true" /> : null}
        </Button>
      </div>
    </div>
  );
}
