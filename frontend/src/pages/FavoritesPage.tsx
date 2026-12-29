import { Heart } from "lucide-react";
import { Link, useSearchParams } from "react-router";

import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, PageHeader } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { useMyFavorites } from "@/features/favorites/api";
import { renderFavorite } from "@/features/favorites/favorite-action";
import { ProductGrid } from "@/features/products/components/ProductGrid";
import { pluralize } from "@/lib/format";

export default function FavoritesPage() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("pagina")) || 1);
  const query = useMyFavorites(page);

  return (
    <div className="container-page pb-12">
      <title>Mis favoritos · Ecológica</title>
      <PageHeader
        title="Mis favoritos"
        description={
          query.data?.total
            ? `${pluralize(query.data.total, "producto guardado", "productos guardados")}. Te avisamos si baja el precio o vuelve a estar disponible.`
            : "Guarda lo que te interesa y te avisamos si baja de precio."
        }
      />
      {query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data && query.data.items.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="Aún no tienes favoritos"
          description="Toca el corazón en un producto para guardarlo aquí."
          action={
            <Button asChild>
              <Link to="/explorar">Explorar productos</Link>
            </Button>
          }
        />
      ) : (
        <>
          <ProductGrid
            items={query.data?.items}
            loading={query.isPending}
            dimmed={query.isPlaceholderData}
            renderAction={renderFavorite}
          />
          {query.data ? (
            <Pagination
              className="mt-10"
              page={query.data.page}
              pages={query.data.pages}
              onChange={(p) => {
                setParams({ pagina: String(p) });
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
