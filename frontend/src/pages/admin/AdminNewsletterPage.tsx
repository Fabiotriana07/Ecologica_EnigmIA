import { Download, Mail, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminApi, useAdminAction, useSubscribers } from "@/features/admin/api";
import { SearchInput } from "@/features/admin/components";
import { api, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

async function downloadCsv() {
  const text = await api<string>("/admin/newsletter.csv", { responseType: "text" });
  // El navegador quita el BOM al leer el texto; se vuelve a poner para que Excel lea las tildes.
  const body = text.startsWith("\ufeff") ? text : `\ufeff${text}`;
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `boletin-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminNewsletterPage() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const query = useSubscribers({ q: q || undefined, page });
  const remove = useAdminAction(adminApi.deleteSubscriber);

  return (
    <div className="space-y-5">
      <title>Boletín · Panel</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">Boletín</h1>
          <p className="mt-1 max-w-2xl text-muted-foreground">
            Personas que aceptaron recibir ofertas por correo. Descarga la lista para cargarla en tu
            herramienta de correo. Si alguien pide salir, bórralo aquí y allá.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={exporting}
          onClick={() => {
            setExporting(true);
            downloadCsv()
              .catch((err: unknown) => toast.error(errorMessage(err)))
              .finally(() => setExporting(false));
          }}
        >
          {exporting ? <Spinner label="Exportando" /> : <Download aria-hidden="true" />}
          Descargar CSV
        </Button>
      </div>
      <SearchInput
        value={q}
        onSearch={(v) => {
          setQ(v);
          setPage(1);
        }}
        placeholder="Buscar correo"
      />
      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          icon={Mail}
          title={q ? "Ningún correo coincide" : "Aún no hay suscriptores"}
          description="Las suscripciones llegan desde el formulario del pie de página."
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {query.data.total} {query.data.total === 1 ? "suscriptor" : "suscriptores"}
          </p>
          <div
            className={cn(
              "overflow-hidden rounded-xl border bg-card",
              query.isPlaceholderData && "opacity-60",
            )}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Correo</TableHead>
                  <TableHead className="hidden sm:table-cell">Desde</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.items.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="break-all">{s.email}</TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                      {formatDate(s.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Borrar ${s.email}`}
                        onClick={() =>
                          remove.mutate(
                            { id: s.id },
                            {
                              onSuccess: () => toast.success("Correo borrado del boletín"),
                              onError: (err) => toast.error(errorMessage(err)),
                            },
                          )
                        }
                      >
                        <Trash2 />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={query.data.page} pages={query.data.pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
