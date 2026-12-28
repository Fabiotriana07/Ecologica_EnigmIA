import { ExternalLink, Flag, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { ChoiceCards } from "@/components/common/Choice";
import { Field } from "@/components/common/Field";
import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { adminApi, useAdminAction, useAdminReports } from "@/features/admin/api";
import { FilterTabs } from "@/features/admin/components";
import { errorMessage } from "@/lib/api";
import { REPORT_REASON_LABELS } from "@/lib/constants";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminReport } from "@/types";

const TARGET_LABEL = {
  listing: "Publicación",
  user: "Perfil",
  message: "Mensaje",
  review: "Reseña",
} as const;
const STATUS_LABEL = { open: "Abierto", resolved: "Resuelto", dismissed: "Descartado" } as const;

function ReportPanel({ report, onClose }: { report: AdminReport; onClose: () => void }) {
  const [action, setAction] = useState<"none" | "hide_target" | "suspend_user">("none");
  const [note, setNote] = useState("");
  const resolve = useAdminAction(adminApi.resolveReport);
  const isOpen = report.status === "open";

  async function decide(status: "resolved" | "dismissed") {
    try {
      await resolve.mutateAsync({
        id: report.id,
        status,
        action: status === "dismissed" ? "none" : action,
        note,
      });
      toast.success(status === "resolved" ? "Reporte resuelto" : "Reporte descartado");
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const actionOptions = [
    {
      value: "none" as const,
      label: "Solo cerrar el reporte",
      description: "Sin acciones sobre el contenido.",
    },
    ...(report.target_type !== "user"
      ? [
          {
            value: "hide_target" as const,
            label: "Ocultar el contenido",
            description: "Deja de verse y se avisa a quien lo publicó.",
          },
        ]
      : []),
    ...(report.target.owner_id
      ? [
          {
            value: "suspend_user" as const,
            label: `Suspender a ${report.target.owner_name ?? "la cuenta"}`,
            description: "Cierra sus sesiones y oculta sus publicaciones.",
          },
        ]
      : []),
  ];

  return (
    <>
      <SheetHeader className="border-b px-5 py-4">
        <SheetTitle>
          {TARGET_LABEL[report.target_type]} reportad
          {report.target_type === "listing" || report.target_type === "review" ? "a" : "o"}
        </SheetTitle>
        <SheetDescription>
          {REPORT_REASON_LABELS[report.reason]} · {formatRelative(report.created_at)}
        </SheetDescription>
      </SheetHeader>
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <section className="rounded-lg border p-4">
          <p className="text-xs font-semibold text-muted-foreground uppercase">Contenido</p>
          <p className="mt-1 font-semibold">{report.target.label}</p>
          {report.target.owner_name ? (
            <p className="text-sm text-muted-foreground">De {report.target.owner_name}</p>
          ) : null}
          {report.target.excerpt ? (
            <p className="mt-2 line-clamp-6 text-sm whitespace-pre-line">{report.target.excerpt}</p>
          ) : null}
          {report.target.link ? (
            <Link
              to={report.target.link}
              target="_blank"
              className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Abrir en otra pestaña <ExternalLink className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </section>
        <section>
          <p className="text-xs font-semibold text-muted-foreground uppercase">
            Reporte de {report.reporter_name}
          </p>
          <p className="mt-1 text-sm">{report.details || "Sin detalles adicionales."}</p>
          {report.open_reports_on_target > 1 ? (
            <p className="mt-2 rounded-md bg-highlight/15 px-3 py-2 text-sm font-medium text-highlight-foreground">
              {report.open_reports_on_target} reportes abiertos sobre este mismo contenido.
            </p>
          ) : null}
        </section>
        {isOpen ? (
          <>
            <section className="space-y-2">
              <p className="text-sm font-medium">Acción</p>
              <ChoiceCards
                name="action"
                label="Acción"
                columns={1}
                value={action}
                onChange={setAction}
                options={actionOptions}
              />
            </section>
            <Field
              label="Nota de resolución"
              optional
              description="Si ocultas o suspendes, este texto se muestra como motivo."
            >
              <Textarea
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
          </>
        ) : (
          <p className="rounded-md bg-muted px-3 py-2 text-sm">
            {STATUS_LABEL[report.status]}
            {report.resolution_note ? `: ${report.resolution_note}` : ""}
          </p>
        )}
      </div>
      {isOpen ? (
        <SheetFooter className="flex-row gap-2 border-t px-5 py-3.5">
          <Button
            variant="outline"
            className="flex-1"
            disabled={resolve.isPending}
            onClick={() => void decide("dismissed")}
          >
            Descartar
          </Button>
          <Button
            className="flex-1"
            disabled={resolve.isPending}
            onClick={() => void decide("resolved")}
          >
            {resolve.isPending ? <Spinner label="Guardando" /> : <ShieldCheck aria-hidden="true" />}
            Resolver
          </Button>
        </SheetFooter>
      ) : null}
    </>
  );
}

export default function AdminReportsPage() {
  const [status, setStatus] = useState<"open" | "resolved" | "dismissed" | "">("open");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AdminReport | null>(null);
  const query = useAdminReports({ status: status || undefined, page });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">Reportes</h1>
        <p className="mt-1 text-muted-foreground">Lo que la comunidad marcó para revisar.</p>
      </div>
      <FilterTabs
        value={status}
        onChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        options={[
          { value: "open", label: "Abiertos" },
          { value: "resolved", label: "Resueltos" },
          { value: "dismissed", label: "Descartados" },
        ]}
      />
      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          icon={Flag}
          title={status === "open" ? "No hay reportes pendientes" : "Nada por aquí"}
          description="Cuando alguien reporte algo, aparecerá en esta cola."
        />
      ) : (
        <>
          <ul
            className={cn(
              "divide-y overflow-hidden rounded-xl border bg-card",
              query.isPlaceholderData && "opacity-60",
            )}
          >
            {query.data.items.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setSelected(r)}
                  className="flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/60"
                >
                  <span className="mt-0.5 rounded-full bg-destructive/10 p-2 text-destructive">
                    <Flag className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">
                        {TARGET_LABEL[r.target_type]}
                      </span>
                      <span className="text-sm font-semibold">
                        {REPORT_REASON_LABELS[r.reason]}
                      </span>
                      {r.open_reports_on_target > 1 ? (
                        <span className="rounded-full bg-highlight/20 px-2 py-0.5 text-xs font-semibold text-highlight-foreground">
                          {r.open_reports_on_target} reportes
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block truncate text-sm">{r.target.label}</span>
                    <span className="block text-xs text-muted-foreground">
                      Por {r.reporter_name} · {formatRelative(r.created_at)}
                      {r.status !== "open" ? ` · ${STATUS_LABEL[r.status]}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Pagination page={query.data.page} pages={query.data.pages} onChange={setPage} />
        </>
      )}
      <Sheet open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="flex w-full flex-col p-0 sm:max-w-lg">
          {selected ? (
            <ReportPanel key={selected.id} report={selected} onClose={() => setSelected(null)} />
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
