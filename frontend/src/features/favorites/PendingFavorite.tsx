import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { useAuth } from "@/features/auth/auth-context";
import { takePendingFavorite, useToggleFavorite } from "@/features/favorites/api";

/** Si alguien tocó el corazón sin sesión, al entrar se guarda el favorito que quería. */
export function PendingFavorite() {
  const { status } = useAuth();
  const toggle = useToggleFavorite();
  const done = useRef(false);

  useEffect(() => {
    if (status !== "authenticated" || done.current) return;
    done.current = true;
    const id = takePendingFavorite();
    if (id === null) return;
    toggle.mutate(
      { id, value: true },
      {
        onSuccess: () => toast.success("Guardado en favoritos"),
        onError: () => undefined,
      },
    );
  }, [status, toggle]);

  return null;
}
