import { useLocation } from "react-router";

import { WHATSAPP_NUMBER } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** Ícono oficial simplificado de WhatsApp (lucide no lo incluye). */
function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.28-.1-.48-.15-.68.15-.2.3-.78.97-.95 1.17-.18.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.38-.03-.53-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.68-.51h-.58c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.42-.08-.12-.28-.2-.58-.35Zm-5.42 7.4h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.9-9.88a9.83 9.83 0 0 1 9.88 9.89c0 5.45-4.44 9.88-9.89 9.88Zm8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.17-1.24-6.16-3.48-8.41Z" />
    </svg>
  );
}

/** Botón flotante para escribirle a la tienda por WhatsApp. Solo aparece si hay número configurado. */
export function WhatsAppButton() {
  const { pathname } = useLocation();
  if (!WHATSAPP_NUMBER) return null;
  const onProduct = pathname.startsWith("/p/");
  const text = encodeURIComponent("Hola, tengo una pregunta sobre la tienda.");
  return (
    <a
      href={`https://wa.me/${WHATSAPP_NUMBER.replace(/\D/g, "")}?text=${text}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Escríbenos por WhatsApp"
      className={cn(
        "fixed right-4 z-30 flex size-13 items-center justify-center rounded-full bg-[#1f9d55] text-white shadow-(--shadow-lift) transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none md:right-6 md:bottom-6",
        // En el celular va sobre la barra inferior (y sobre la barra de compra en la ficha).
        onProduct
          ? "bottom-[calc(9.5rem+env(safe-area-inset-bottom))]"
          : "bottom-[calc(5rem+env(safe-area-inset-bottom))]",
      )}
    >
      <WhatsAppIcon className="size-7" />
    </a>
  );
}
