import { History, Search } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { addRecentSearch, clearRecentSearches, getRecentSearches } from "@/lib/recent-searches";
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
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const blurTimer = useRef<number | undefined>(undefined);
  const listId = useId();
  const inputId = useId();

  // Si cambia la búsqueda en la URL (atrás/adelante), sincroniza el input.
  if (urlQuery !== syncedQuery) {
    setSyncedQuery(urlQuery);
    setValue(urlQuery);
  }

  const suggestions = recent.filter(
    (r) => !value.trim() || r.toLowerCase().includes(value.trim().toLowerCase()),
  );
  const showList = open && suggestions.length > 0;

  function go(q: string) {
    const term = q.trim();
    addRecentSearch(term);
    setOpen(false);
    setActive(-1);
    navigate(term ? `/explorar?q=${encodeURIComponent(term)}` : "/explorar");
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    go(active >= 0 && suggestions[active] ? suggestions[active] : value);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!showList) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <form role="search" onSubmit={onSubmit} className={cn("relative w-full", className)}>
      <label htmlFor={inputId} className="sr-only">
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
        id={inputId}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setActive(-1);
        }}
        onFocus={() => {
          window.clearTimeout(blurTimer.current);
          setRecent(getRecentSearches());
          setOpen(true);
        }}
        onBlur={() => {
          blurTimer.current = window.setTimeout(() => setOpen(false), 150);
        }}
        onKeyDown={onKeyDown}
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

      {showList ? (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border bg-popover py-1.5 shadow-(--shadow-float)">
          <div className="flex items-center justify-between px-4 pt-1 pb-1.5">
            <span className="text-xs font-semibold text-muted-foreground uppercase">
              Búsquedas recientes
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                clearRecentSearches();
                setRecent([]);
              }}
              className="cursor-pointer text-xs font-medium text-primary hover:underline"
            >
              Borrar
            </button>
          </div>
          <ul id={listId} role="listbox" aria-label="Búsquedas recientes">
            {suggestions.map((s, i) => (
              <li
                key={s}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(s)}
                className={cn(
                  "flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm",
                  i === active ? "bg-accent" : "hover:bg-accent",
                )}
              >
                <History className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="flex-1 truncate">{s}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </form>
  );
}
