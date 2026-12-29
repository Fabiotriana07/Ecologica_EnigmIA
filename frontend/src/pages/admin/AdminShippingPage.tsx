import { Pencil, Plus, Trash2, Truck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { CityCombobox } from "@/components/common/CityCombobox";
import { Field, FormError, PrefixInput } from "@/components/common/Field";
import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminApi, useAdminAction, useShippingRates } from "@/features/admin/api";
import { ApiError, errorMessage } from "@/lib/api";
import { formatPrice, formatThousands, parseDigits } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { City, ShippingRate } from "@/types";

function RateDialog({ rate, onClose }: { rate: ShippingRate | "new"; onClose: () => void }) {
  const save = useAdminAction(adminApi.saveRate);
  const existing = rate === "new" ? null : rate;
  const [city, setCity] = useState<City | null>(existing?.city ?? null);
  const [price, setPrice] = useState<number | null>(existing?.price ?? null);
  const [daysMin, setDaysMin] = useState(String(existing?.days_min ?? 1));
  const [daysMax, setDaysMax] = useState(String(existing?.days_max ?? 3));
  const [active, setActive] = useState(existing?.is_active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!city) {
      setErrors({ city_id: "Elige la ciudad." });
      return;
    }
    try {
      await save.mutateAsync({
        city_id: city.id,
        price: price ?? 0,
        days_min: Number(daysMin || 0),
        days_max: Number(daysMax || 0),
        is_active: active,
      });
      toast.success(`Tarifa de ${city.name} guardada`);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields);
      else setError(errorMessage(err));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {existing ? `Envío a ${existing.city.name}` : "Nueva ciudad de envío"}
          </DialogTitle>
          <DialogDescription>El cliente ve este costo y tiempo antes de pagar.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FormError message={error} />
          {existing ? null : (
            <Field label="Ciudad" error={errors.city_id}>
              <CityCombobox value={city} onChange={setCity} invalid={Boolean(errors.city_id)} />
            </Field>
          )}
          <Field
            label="Costo del envío"
            error={errors.price}
            description="Pon 0 para envío gratis."
          >
            <PrefixInput
              prefix="$"
              inputMode="numeric"
              value={formatThousands(price)}
              onChange={(e) => setPrice(parseDigits(e.target.value))}
              className="h-11 tabular"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Días mínimos" error={errors.days_min}>
              <Input
                inputMode="numeric"
                value={daysMin}
                onChange={(e) => setDaysMin(e.target.value.replace(/\D/g, ""))}
              />
            </Field>
            <Field label="Días máximos" error={errors.days_max}>
              <Input
                inputMode="numeric"
                value={daysMax}
                onChange={(e) => setDaysMax(e.target.value.replace(/\D/g, ""))}
              />
            </Field>
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-sm">
            Activa (se puede comprar con envío a esta ciudad)
            <Switch checked={active} onCheckedChange={setActive} aria-label="Tarifa activa" />
          </label>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Spinner label="Guardando" /> : null}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminShippingPage() {
  const query = useShippingRates();
  const remove = useAdminAction(adminApi.deleteRate);
  const [editing, setEditing] = useState<ShippingRate | "new" | null>(null);

  return (
    <div className="space-y-5">
      <title>Envíos · Panel</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">Envíos</h1>
          <p className="mt-1 text-muted-foreground">
            A qué ciudades llega la tienda, cuánto cuesta y cuánto tarda.
          </p>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus aria-hidden="true" /> Agregar ciudad
        </Button>
      </div>
      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="Aún no hay ciudades con envío"
          description="Sin al menos una ciudad nadie puede comprar."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ciudad</TableHead>
                <TableHead className="text-right">Costo</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Tiempo</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.map((rate) => (
                <TableRow key={rate.id} className={cn(!rate.is_active && "opacity-60")}>
                  <TableCell>
                    {rate.city.name}
                    <span className="block text-xs text-muted-foreground">
                      {rate.city.department}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular">
                    {rate.price ? formatPrice(rate.price) : "Gratis"}
                  </TableCell>
                  <TableCell className="hidden text-right sm:table-cell">
                    {rate.days_min}–{rate.days_max} días
                  </TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold",
                        rate.is_active
                          ? "bg-cond-like-new-bg text-cond-like-new-fg"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {rate.is_active ? "Activa" : "Pausada"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Editar envío a ${rate.city.name}`}
                        onClick={() => setEditing(rate)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Borrar envío a ${rate.city.name}`}
                        onClick={() =>
                          remove.mutate(
                            { id: rate.id },
                            {
                              onSuccess: () => toast.success(`${rate.city.name} ya no tiene envío`),
                              onError: (err) => toast.error(errorMessage(err)),
                            },
                          )
                        }
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {editing ? <RateDialog rate={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
