import { Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { cn } from "@/lib/utils";

export function SearchBar({
  className,
  size = "md",
  autoFocus,
}: {
  className?: string;
  size?: "md" | "lg";
  autoFocus?: boolean;
}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const urlQuery = params.get("q") ?? "";
  const [value, setValue] = useState(urlQuery);
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);
  // Si cambia la búsqueda en la URL (atrás/adelante), sincroniza el input.
  if (urlQuery !== syncedQuery) {
    setSyncedQuery(urlQuery);
    setValue(urlQuery);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const q = value.trim();
    navigate(q ? `/explorar?q=${encodeURIComponent(q)}` : "/explorar");
  }

  return (
    <form role="search" onSubmit={onSubmit} className={cn("relative w-full", className)}>
      <label htmlFor={`search-${size}`} className="sr-only">
        Buscar publicaciones
      </label>
      <Search
        className={cn(
          "pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground",
          size === "lg" ? "size-5" : "size-4",
        )}
        aria-hidden="true"
      />
      <input
        id={`search-${size}`}
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        autoFocus={autoFocus}
        maxLength={100}
        placeholder="Busca un televisor, una lavadora, una nevera…"
        className={cn(
          "w-full rounded-full border border-input bg-card pr-24 text-foreground shadow-xs transition-[box-shadow,border-color] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30",
          size === "lg" ? "h-14 pl-11 text-base" : "h-11 pl-10 text-[15px]",
        )}
      />
      <button
        type="submit"
        className={cn(
          "absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded-full bg-primary font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
          size === "lg" ? "h-11 px-5 text-[15px]" : "h-8 px-4 text-sm",
        )}
      >
        Buscar
      </button>
    </form>
  );
}
