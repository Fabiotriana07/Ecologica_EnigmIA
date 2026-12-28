import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, XCircle } from "lucide-react";
import { useEffect } from "react";
import { Link, useSearchParams } from "react-router";

import { FullPageSpinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { fetchMe, verifyEmail } from "@/features/auth/api";
import { useAuth } from "@/features/auth/auth-context";
import { errorMessage } from "@/lib/api";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { status, setUser } = useAuth();

  // useQuery evita que el token se use dos veces (StrictMode, re-montajes).
  const verification = useQuery({
    queryKey: ["verify-email", token],
    queryFn: () => verifyEmail(token).then(() => true),
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (verification.isSuccess && status === "authenticated") {
      fetchMe()
        .then(setUser)
        .catch(() => undefined);
    }
  }, [verification.isSuccess, status, setUser]);

  if (token && verification.isPending) return <FullPageSpinner />;

  const ok = verification.isSuccess;
  return (
    <div className="container-page py-16">
      <title>Verificar correo · Ecológica</title>
      <div className="mx-auto max-w-md rounded-xl border bg-card p-8 text-center shadow-(--shadow-card)">
        {ok ? (
          <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden="true" />
        ) : (
          <XCircle className="mx-auto size-12 text-destructive" aria-hidden="true" />
        )}
        <h1 className="mt-4 text-2xl font-bold">
          {ok ? "¡Correo confirmado!" : "No pudimos confirmar tu correo"}
        </h1>
        <p className="mt-2 text-muted-foreground">
          {ok
            ? "Ya puedes publicar tus aparatos y conversar con otras personas."
            : token
              ? errorMessage(verification.error, "El enlace no es válido o ya venció.")
              : "El enlace está incompleto."}
        </p>
        <div className="mt-6 flex flex-col gap-2">
          {ok ? (
            <Button asChild size="lg">
              <Link to="/vender">Publicar mi primer aparato</Link>
            </Button>
          ) : (
            <Button asChild size="lg">
              <Link to={status === "authenticated" ? "/cuenta" : "/ingresar"}>
                {status === "authenticated" ? "Reenviar desde mi cuenta" : "Ingresar"}
              </Link>
            </Button>
          )}
          <Button asChild variant="ghost">
            <Link to="/">Ir al inicio</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
