import { isRouteErrorResponse, useRouteError } from "react-router";

import { ErrorState } from "@/components/common/States";
import NotFoundPage from "@/pages/NotFoundPage";

export default function RouteErrorPage() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />;
  }

  // Un chunk viejo tras un despliegue: recargar resuelve.
  const isChunkError =
    error instanceof Error && /dynamically imported module|Loading chunk/i.test(error.message);

  return (
    <div className="container-page py-16">
      <ErrorState
        title={isChunkError ? "Hay una versión nueva" : "Algo salió mal"}
        description={
          isChunkError
            ? "Recarga la página para seguir."
            : "Tuvimos un problema mostrando esta página. Inténtalo de nuevo."
        }
        onRetry={() => window.location.reload()}
      />
    </div>
  );
}
