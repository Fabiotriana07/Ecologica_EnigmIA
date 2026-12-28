import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";

import { FullPageSpinner } from "@/components/common/States";
import { useAuth } from "@/features/auth/auth-context";
import { safeNext } from "@/lib/utils";
import NotFoundPage from "@/pages/NotFoundPage";

/** Solo deja pasar con sesión; si no, va a /ingresar?next=<ruta actual>. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "anonymous") {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/ingresar?next=${next}`} replace />;
  }
  return <Outlet />;
}

/** Para quien no es admin, el panel no existe. */
export function RequireAdmin() {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "anonymous") {
    const next = encodeURIComponent(location.pathname);
    return <Navigate to={`/ingresar?next=${next}`} replace />;
  }
  if (user?.role !== "admin") return <NotFoundPage />;
  return <Outlet />;
}

/** Páginas de login/registro: si ya hay sesión, redirige. */
export function GuestOnly() {
  const { status } = useAuth();
  const [params] = useSearchParams();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "authenticated") return <Navigate to={safeNext(params.get("next"))} replace />;
  return <Outlet />;
}
