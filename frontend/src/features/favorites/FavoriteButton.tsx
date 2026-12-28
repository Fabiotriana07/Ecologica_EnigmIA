import { Heart } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";

import { useAuth } from "@/features/auth/auth-context";
import { setPendingFavorite, useToggleFavorite } from "@/features/favorites/api";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

export function FavoriteButton({
  listingId,
  isFavorite,
  variant = "overlay",
  className,
}: {
  listingId: number;
  isFavorite: boolean;
  variant?: "overlay" | "inline";
  className?: string;
}) {
  const { status } = useAuth();
  const toggle = useToggleFavorite();
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();

  function onClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (status !== "authenticated") {
      setPendingFavorite(listingId);
      navigate(`/ingresar?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    toggle.mutate(
      { id: listingId, value: !isFavorite },
      {
        onSuccess: () => {
          if (!isFavorite) toast.success("Guardado en favoritos");
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    );
  }

  const label = isFavorite ? "Quitar de favoritos" : "Guardar en favoritos";
  const icon = (
    <motion.span
      key={isFavorite ? "on" : "off"}
      initial={isFavorite && !reduceMotion ? { scale: 0.6 } : false}
      animate={{ scale: 1 }}
      transition={{ type: "spring", stiffness: 520, damping: 14 }}
      className="flex"
    >
      <Heart
        className={cn(
          "size-5 transition-colors",
          isFavorite
            ? "fill-destructive text-destructive"
            : variant === "overlay"
              ? "text-foreground"
              : "",
        )}
        aria-hidden="true"
      />
    </motion.span>
  );

  if (variant === "inline") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={isFavorite}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          className,
        )}
      >
        {icon}
        {isFavorite ? "Guardado" : "Guardar"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isFavorite}
      aria-label={label}
      title={label}
      className={cn(
        "flex size-10 cursor-pointer items-center justify-center rounded-full bg-card/90 shadow-(--shadow-card) backdrop-blur-sm transition-[background-color,transform] hover:scale-105 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-95",
        className,
      )}
    >
      {icon}
    </button>
  );
}
