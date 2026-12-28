import { Eye, EyeOff, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { Pagination } from "@/components/common/Pagination";
import { ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminApi, useAdminAction, useAdminListings } from "@/features/admin/api";
import { FilterTabs, ReasonDialog, SearchInput } from "@/features/admin/components";
import { StatusBadge } from "@/features/listings/components/badges";
import { ListingPhoto } from "@/features/listings/components/ListingPhoto";
import { errorMessage } from "@/lib/api";
import { formatPrice, formatRelative } from "@/lib/format";
import { listingPath, profilePath } from "@/lib/paths";
import { cn } from "@/lib/utils";
import type { AdminListing } from "@/types";

type Status = "active" | "hidden" | "reserved" | "sold" | "paused" | "draft";

export default function AdminListingsPage() {
  const [status, setStatus] = useState<Status | "">("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [hiding, setHiding] = useState<AdminListing | null>(null);
  const query = useAdminListings({ status: status || undefined, q: q || undefined, page });
  const hide = useAdminAction(adminApi.hideListing);
  const restore = useAdminAction(adminApi.restoreListing);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">Publicaciones</h1>
        <p className="mt-1 text-muted-foreground">
          Busca, revisa y oculta lo que no cumpla las normas.
        </p>
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "Todas" },
            { value: "active", label: "Activas" },
            { value: "hidden", label: "Ocultas" },
            { value: "reserved", label: "Reservadas" },
            { value: "sold", label: "Vendidas" },
            { value: "paused", label: "Pausadas" },
          ]}
        />
        <SearchInput
          value={q}
          onSearch={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Buscar por título o marca"
        />
      </div>
      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : (
        <>
          <div
            className={cn(
              "overflow-hidden rounded-xl border bg-card",
              query.isPlaceholderData && "opacity-60",
            )}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Publicación</TableHead>
                  <TableHead className="hidden md:table-cell">Vendedor</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Precio</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                      Sin resultados.
                    </TableCell>
                  </TableRow>
                ) : null}
                {query.data.items.map((li) => (
                  <TableRow key={li.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="hidden w-14 shrink-0 overflow-hidden rounded-md sm:block">
                          <ListingPhoto cover={li.cover} alt="" sizes="56px" />
                        </div>
                        <div className="min-w-0">
                          <p className="max-w-[9rem] truncate font-medium sm:max-w-[18rem]">
                            {li.title || "Sin título"}
                          </p>
                          <p className="max-w-[9rem] truncate text-xs text-muted-foreground sm:max-w-[18rem]">
                            {li.category} · {formatRelative(li.created_at)}
                          </p>
                          {li.hidden_reason ? (
                            <p className="max-w-[9rem] truncate text-xs text-destructive sm:max-w-[18rem]">
                              {li.hidden_reason}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <Link to={profilePath(li.seller_id)} className="hover:underline">
                        {li.seller_name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={li.status} />
                    </TableCell>
                    <TableCell className="hidden text-right tabular sm:table-cell">
                      {li.price ? formatPrice(li.price) : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button asChild size="icon-sm" variant="ghost" aria-label="Ver publicación">
                          <Link to={listingPath(li)} target="_blank">
                            <Eye />
                          </Link>
                        </Button>
                        {li.status === "hidden" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={restore.isPending}
                            aria-label={`Restaurar «${li.title}»`}
                            onClick={async () => {
                              try {
                                await restore.mutateAsync({ id: li.id });
                                toast.success("Publicación restaurada");
                              } catch (err) {
                                toast.error(errorMessage(err));
                              }
                            }}
                          >
                            <RotateCcw aria-hidden="true" />{" "}
                            <span className="hidden sm:inline">Restaurar</span>
                          </Button>
                        ) : li.status !== "deleted" && li.status !== "draft" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive"
                            aria-label={`Ocultar «${li.title}»`}
                            onClick={() => setHiding(li)}
                          >
                            <EyeOff aria-hidden="true" />{" "}
                            <span className="hidden sm:inline">Ocultar</span>
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={query.data.page} pages={query.data.pages} onChange={setPage} />
        </>
      )}
      {hiding ? (
        <ReasonDialog
          open
          onOpenChange={(o) => !o && setHiding(null)}
          title="Ocultar publicación"
          description={`«${hiding.title}» dejará de verse y se avisará a ${hiding.seller_name}.`}
          confirmLabel="Ocultar"
          pending={hide.isPending}
          onConfirm={async (reason) => {
            try {
              await hide.mutateAsync({ id: hiding.id, reason });
              toast.success("Publicación oculta");
              setHiding(null);
            } catch (err) {
              toast.error(errorMessage(err));
            }
          }}
        />
      ) : null}
    </div>
  );
}
