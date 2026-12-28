import { useState } from "react";

import { Pagination } from "@/components/common/Pagination";
import { ErrorState, Spinner } from "@/components/common/States";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuditLogs } from "@/features/admin/api";
import { FilterTabs } from "@/features/admin/components";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const ACTIONS: Record<string, string> = {
  "listing.hide": "Ocultó una publicación",
  "listing.restore": "Restauró una publicación",
  "user.suspend": "Suspendió una cuenta",
  "user.reactivate": "Reactivó una cuenta",
  "user.role": "Cambió un rol",
  "review.hide": "Ocultó una reseña",
  "review.restore": "Mostró una reseña",
  "message.hide": "Ocultó un mensaje",
  "report.resolve": "Atendió un reporte",
  "category.create": "Creó una categoría",
  "category.update": "Editó una categoría",
};

const ENTITY_LABEL: Record<string, string> = {
  listing: "Publicación",
  user: "Usuario",
  review: "Reseña",
  message: "Mensaje",
  report: "Reporte",
  category: "Categoría",
};

const META_VALUES: Record<string, string> = {
  hide_target: "ocultar el contenido",
  suspend_user: "suspender la cuenta",
  resolved: "resuelto",
  dismissed: "descartado",
  admin: "administrador",
  user: "usuario",
};

function metaValue(value: string) {
  return META_VALUES[value] ?? value;
}

function describeMeta(meta: Record<string, unknown>): string {
  const parts: string[] = [];
  if (typeof meta.reason === "string") parts.push(`Motivo: ${meta.reason}`);
  if (typeof meta.note === "string" && meta.note) parts.push(`Nota: ${meta.note}`);
  if (typeof meta.action === "string" && meta.action !== "none")
    parts.push(`Acción: ${metaValue(meta.action)}`);
  if (typeof meta.status === "string") parts.push(`Estado: ${metaValue(meta.status)}`);
  if (typeof meta.role === "string") parts.push(`Rol: ${metaValue(meta.role)}`);
  if (Array.isArray(meta.fields)) parts.push(`Campos: ${meta.fields.join(", ")}`);
  if (typeof meta.slug === "string") parts.push(`Slug: ${meta.slug}`);
  return parts.join(" · ");
}

export default function AdminAuditPage() {
  const [entity, setEntity] = useState<string>("");
  const [page, setPage] = useState(1);
  const query = useAuditLogs({ entity_type: entity || undefined, page });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">Auditoría</h1>
        <p className="mt-1 text-muted-foreground">
          Cada acción del equipo de moderación queda registrada.
        </p>
      </div>
      <FilterTabs
        value={entity}
        onChange={(v) => {
          setEntity(v);
          setPage(1);
        }}
        options={[
          { value: "", label: "Todo" },
          ...Object.entries(ENTITY_LABEL).map(([value, label]) => ({ value, label })),
        ]}
      />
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
                  <TableHead>Cuándo</TableHead>
                  <TableHead>Quién</TableHead>
                  <TableHead>Qué</TableHead>
                  <TableHead className="hidden lg:table-cell">Detalle</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                      Todavía no hay acciones registradas.
                    </TableCell>
                  </TableRow>
                ) : null}
                {query.data.items.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="text-sm whitespace-nowrap">
                      {formatDate(a.created_at, { year: undefined })}
                      <span className="block text-xs text-muted-foreground">
                        {formatTime(a.created_at)}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm">{a.actor_name ?? "Sistema"}</TableCell>
                    <TableCell className="text-sm">
                      {ACTIONS[a.action] ?? a.action}
                      <span className="block text-xs text-muted-foreground">
                        {ENTITY_LABEL[a.entity_type] ?? a.entity_type} #{a.entity_id}
                      </span>
                    </TableCell>
                    <TableCell className="hidden max-w-md text-sm whitespace-normal text-muted-foreground lg:table-cell">
                      {describeMeta(a.meta)}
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
