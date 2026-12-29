import { Eye, EyeOff, Star } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { Pagination } from "@/components/common/Pagination";
import { RatingStars } from "@/components/common/RatingStars";
import { EmptyState, ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { adminApi, useAdminAction, useAdminReviews } from "@/features/admin/api";
import { FilterTabs } from "@/features/admin/components";
import { errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { adminOrderPath, adminProductPath } from "@/lib/paths";
import { cn } from "@/lib/utils";

export default function AdminReviewsPage() {
  const [filter, setFilter] = useState<"visible" | "hidden" | "low" | "">("");
  const [page, setPage] = useState(1);
  const query = useAdminReviews({
    hidden: filter === "hidden" ? true : filter === "visible" ? false : undefined,
    rating: filter === "low" ? 1 : undefined,
    page,
  });
  const hide = useAdminAction(adminApi.hideReview);
  const restore = useAdminAction(adminApi.restoreReview);

  return (
    <div className="space-y-5">
      <title>Reseñas · Panel</title>
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">Reseñas</h1>
        <p className="mt-1 text-muted-foreground">
          Opiniones de compradores verificados. Oculta las ofensivas o que no hablen del producto.
        </p>
      </div>
      <FilterTabs
        value={filter}
        onChange={(v) => {
          setFilter(v);
          setPage(1);
        }}
        options={[
          { value: "", label: "Todas" },
          { value: "visible", label: "Visibles" },
          { value: "hidden", label: "Ocultas" },
          { value: "low", label: "De 1 estrella" },
        ]}
      />
      {query.isPending ? (
        <div className="flex justify-center py-16 text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState icon={Star} title="No hay reseñas con este filtro" />
      ) : (
        <>
          <ul className={cn("space-y-3", query.isPlaceholderData && "opacity-60")}>
            {query.data.items.map((r) => (
              <li
                key={r.id}
                className={cn("rounded-xl border bg-card p-4", r.is_hidden && "opacity-70")}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <RatingStars value={r.rating} />
                    <p className="mt-1 text-sm">
                      <Link
                        to={adminProductPath(r.product_id)}
                        className="font-medium hover:underline"
                      >
                        {r.product_title ?? "Producto"}
                      </Link>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.author_name} ({r.author_email}) · {formatDate(r.created_at)}
                      {r.order_code ? (
                        <>
                          {" · "}
                          <Link to={adminOrderPath(r.order_code)} className="hover:underline">
                            {r.order_code}
                          </Link>
                        </>
                      ) : null}
                    </p>
                  </div>
                  {r.is_hidden ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        restore.mutate(
                          { id: r.id },
                          {
                            onSuccess: () => toast.success("Reseña visible otra vez"),
                            onError: (err) => toast.error(errorMessage(err)),
                          },
                        )
                      }
                    >
                      <Eye aria-hidden="true" /> Mostrar
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive"
                      onClick={() =>
                        hide.mutate(
                          { id: r.id },
                          {
                            onSuccess: () => toast.success("Reseña oculta"),
                            onError: (err) => toast.error(errorMessage(err)),
                          },
                        )
                      }
                    >
                      <EyeOff aria-hidden="true" /> Ocultar
                    </Button>
                  )}
                </div>
                {r.comment ? <p className="mt-2 text-[15px]">{r.comment}</p> : null}
              </li>
            ))}
          </ul>
          <Pagination page={query.data.page} pages={query.data.pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
