import { Link } from "react-router";

import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="9" fill="var(--primary)" />
      <path
        d="M22.5 8.5c-7.5 0-12.5 4-12.5 10 0 1.6.4 3 1.1 4.1C13 17.8 16.4 14.8 20 13.5c-3.2 2-5.8 4.9-7.2 9.3 1.1.5 2.3.7 3.6.7 5.6 0 8.6-4.6 8.6-11.2 0-1.5-.2-2.8-.5-3.8z"
        fill="var(--primary-foreground)"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cn(
        "inline-flex items-center gap-2 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
      aria-label={`${APP_NAME}, ir al inicio`}
    >
      <LogoMark />
      <span className="font-display text-xl font-bold tracking-tight text-foreground">
        {APP_NAME}
      </span>
    </Link>
  );
}
