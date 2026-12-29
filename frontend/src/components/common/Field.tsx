import { Check, Eye, EyeOff } from "lucide-react";
import {
  cloneElement,
  isValidElement,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface FieldProps {
  label: ReactNode;
  error?: string;
  description?: ReactNode;
  optional?: boolean;
  className?: string;
  /** Un solo control (input, textarea…). Recibe id, aria-invalid y aria-describedby. */
  children: ReactElement<Record<string, unknown>>;
  counter?: { value: number; max: number };
  /**
   * Para controles que no reciben `id` en su raíz (p. ej. el `Select` de Radix): la etiqueta
   * apunta a este id, que debes poner tú en el elemento enfocable (el `SelectTrigger`).
   */
  controlId?: string;
}

export function Field({
  label,
  error,
  description,
  optional,
  className,
  children,
  counter,
  controlId,
}: FieldProps) {
  const autoId = useId();
  const id = controlId ?? (children.props.id as string | undefined) ?? autoId;
  const describedBy = error ? `${id}-error` : description ? `${id}-description` : undefined;

  const control = controlId
    ? children
    : isValidElement(children)
      ? cloneElement(children, {
          id,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": describedBy,
        })
      : children;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id} className="text-sm font-medium">
          {label}
          {optional ? <span className="font-normal text-muted-foreground"> (opcional)</span> : null}
        </Label>
        {counter ? (
          <span
            className={cn(
              "text-xs text-muted-foreground tabular",
              counter.value > counter.max && "text-destructive",
            )}
          >
            {counter.value}/{counter.max}
          </span>
        ) : null}
      </div>
      {control}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : description ? (
        <p id={`${id}-description`} className="text-sm text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Input con un prefijo visual (p. ej. «$»). Úsalo dentro de `Field` en vez de envolver un
 * `Input` en un div: así el id y los atributos ARIA llegan al input y la etiqueta lo nombra.
 */
export function PrefixInput({
  prefix,
  wrapperClassName,
  className,
  ...props
}: React.ComponentProps<"input"> & { prefix: ReactNode; wrapperClassName?: string }) {
  return (
    <div className={cn("relative", wrapperClassName)}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-lg font-semibold text-muted-foreground"
      >
        {prefix}
      </span>
      <Input {...props} className={cn("pl-8", className)} />
    </div>
  );
}

export function PasswordInput(props: React.ComponentProps<"input">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className={cn("pr-11", props.className)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function PasswordChecklist({
  value,
  rules,
}: {
  value: string;
  rules: readonly { id: string; label: string; test: (v: string) => boolean }[];
}) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Requisitos de la contraseña">
      {rules.map((rule) => {
        const ok = rule.test(value);
        return (
          <li
            key={rule.id}
            className={cn(
              "flex items-center gap-1.5 transition-colors",
              ok ? "text-success" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-4 items-center justify-center rounded-full border transition-colors",
                ok ? "border-success bg-success text-white" : "border-border",
              )}
              aria-hidden="true"
            >
              {ok ? <Check className="size-3" strokeWidth={3} /> : null}
            </span>
            {rule.label}
            <span className="sr-only">{ok ? " (cumplido)" : " (pendiente)"}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function FormError({ message, className }: { message?: string | null; className?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={cn(
        "rounded-md border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive",
        className,
      )}
    >
      {message}
    </div>
  );
}
