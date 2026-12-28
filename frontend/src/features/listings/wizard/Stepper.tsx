import { Check } from "lucide-react";

import { STEPS, type StepId } from "@/features/listings/wizard/steps";
import { cn } from "@/lib/utils";

export function Stepper({
  current,
  completed,
  onSelect,
  canNavigate,
}: {
  current: StepId;
  completed: (step: StepId) => boolean;
  onSelect: (step: StepId) => void;
  canNavigate: boolean;
}) {
  return (
    <nav aria-label="Pasos para publicar">
      <ol className="flex items-center gap-1.5 sm:gap-2">
        {STEPS.map((step, index) => {
          const isCurrent = step.id === current;
          const done = completed(step.id) && !isCurrent;
          const clickable = canNavigate && !isCurrent;
          return (
            <li key={step.id} className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={!clickable}
                onClick={() => onSelect(step.id)}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "flex min-w-0 items-center gap-2 rounded-full py-1 pr-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  clickable && "cursor-pointer hover:bg-muted",
                )}
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition-colors",
                    isCurrent && "border-primary bg-primary text-primary-foreground",
                    done && "border-primary bg-secondary text-primary",
                    !isCurrent && !done && "bg-card text-muted-foreground",
                  )}
                >
                  {done ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : step.id}
                </span>
                <span
                  className={cn(
                    "hidden truncate text-sm font-medium lg:inline",
                    isCurrent ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {step.label}
                </span>
                <span className="sr-only">
                  {`Paso ${step.id}: ${step.label}${done ? " (completo)" : ""}`}
                </span>
              </button>
              {index < STEPS.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={cn("h-px flex-1 bg-border", done && "bg-primary/40")}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-sm text-muted-foreground lg:hidden">
        Paso {current} de {STEPS.length}:{" "}
        <span className="font-medium text-foreground">{STEPS[current - 1].label}</span>
      </p>
    </nav>
  );
}
