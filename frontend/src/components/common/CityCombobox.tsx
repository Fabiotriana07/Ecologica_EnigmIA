import { Check, ChevronsUpDown, MapPin } from "lucide-react";
import { useDeferredValue, useState } from "react";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCitySearch } from "@/features/catalog/api";
import { cn } from "@/lib/utils";
import type { City } from "@/types";

export function CityCombobox({
  value,
  onChange,
  invalid,
  id,
  placeholder = "Elige la ciudad",
  describedBy,
  label,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
}: {
  value: City | null;
  onChange: (city: City | null) => void;
  invalid?: boolean;
  id?: string;
  placeholder?: string;
  describedBy?: string;
  /** Nombre accesible si no hay un <label> asociado al id. */
  label?: string;
  /** Los pone `Field` al clonar el control. */
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const { data: cities = [], isFetching } = useCitySearch(deferred, open);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || ariaInvalid || undefined}
          aria-describedby={describedBy ?? ariaDescribedBy}
          aria-label={label}
          className={cn(
            "flex h-11 w-full cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-left text-base shadow-xs transition-[box-shadow,border-color] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            invalid && "border-destructive",
          )}
        >
          <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className={cn("flex-1 truncate", !value && "text-muted-foreground")}>
            {value ? `${value.name}, ${value.department}` : placeholder}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Escribe tu ciudad…"
            value={query}
            onValueChange={setQuery}
            className="text-base"
          />
          <CommandList>
            <CommandEmpty>{isFetching ? "Buscando…" : "No encontramos esa ciudad."}</CommandEmpty>
            <CommandGroup>
              {cities.map((city) => (
                <CommandItem
                  key={city.id}
                  value={String(city.id)}
                  onSelect={() => {
                    onChange(city);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  <span className="flex-1">
                    {city.name}
                    <span className="ml-1.5 text-muted-foreground">{city.department}</span>
                  </span>
                  {value?.id === city.id ? <Check className="size-4 text-primary" /> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
