import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/features/auth/auth-context";
import { AddressForm } from "@/features/shop/AddressForm";
import { useAddresses, useDeleteAddress } from "@/features/shop/api";
import { errorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import type { Address } from "@/types";

export default function AddressesPage() {
  const { user } = useAuth();
  const query = useAddresses();
  const remove = useDeleteAddress();
  const [editing, setEditing] = useState<Address | "new" | null>(null);

  return (
    <div className="space-y-5">
      <title>Mis direcciones · Ecológica</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Mis direcciones</h2>
          <p className="mt-1 text-muted-foreground">A dónde te llevamos tus compras.</p>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus aria-hidden="true" /> Agregar dirección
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
          icon={MapPin}
          title="Aún no tienes direcciones"
          description="Agrega una para comprar más rápido."
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {query.data.map((a) => (
            <li key={a.id} className="flex flex-col rounded-xl border bg-card p-4 text-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">
                  {a.label ?? "Dirección"}
                  {a.is_default ? (
                    <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">
                      Predeterminada
                    </span>
                  ) : null}
                </p>
                <div className="flex shrink-0">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Editar ${a.label ?? "dirección"}`}
                    onClick={() => setEditing(a)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Borrar ${a.label ?? "dirección"}`}
                    onClick={() =>
                      remove.mutate(a.id, {
                        onSuccess: () => toast.success("Dirección borrada"),
                        onError: (err) => toast.error(errorMessage(err)),
                      })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <p className="mt-1">{a.recipient_name}</p>
              <p className="text-muted-foreground">
                {a.address_line}
                {a.address_extra ? `, ${a.address_extra}` : ""}
              </p>
              <p className="text-muted-foreground">
                {a.neighborhood ? `${a.neighborhood} · ` : ""}
                {a.city.name}, {a.city.department}
              </p>
              <p className="text-muted-foreground">{a.phone}</p>
              <p className={a.shipping ? "mt-2 text-primary" : "mt-2 text-destructive"}>
                {a.shipping
                  ? `Envío ${a.shipping.price ? formatPrice(a.shipping.price) : "gratis"} · ${a.shipping.days_min}–${a.shipping.days_max} días`
                  : "Sin envíos a esta ciudad por ahora"}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Nueva dirección" : "Editar dirección"}</DialogTitle>
            <DialogDescription>Revisa que la dirección y el celular estén bien.</DialogDescription>
          </DialogHeader>
          {editing !== null ? (
            <AddressForm
              address={editing === "new" ? undefined : editing}
              defaultName={user?.full_name}
              defaultPhone={user?.phone}
              onCancel={() => setEditing(null)}
              onSaved={() => {
                toast.success("Dirección guardada");
                setEditing(null);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
