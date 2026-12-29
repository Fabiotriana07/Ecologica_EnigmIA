import { ArrowLeft, Package } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Composer } from "@/features/chat/components/Composer";
import { MessageList } from "@/features/chat/components/MessageList";
import { useThread } from "@/features/chat/useThread";
import { ProductPhoto } from "@/features/products/components/ProductPhoto";
import { errorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { adminOrderPath, orderPath, productPath } from "@/lib/paths";
import type { ConversationSummary } from "@/types";

/** Hilo completo (encabezado, mensajes y redactor), para el cliente o para el equipo. */
export function ThreadView({
  conversation,
  staff = false,
  backTo,
  actions,
}: {
  conversation: ConversationSummary;
  staff?: boolean;
  backTo: string;
  actions?: ReactNode;
}) {
  const thread = useThread(conversation.id, staff ? "/admin/conversations" : "/conversations");
  const product = conversation.product;

  return (
    <>
      <div className="flex items-center gap-3 border-b bg-card px-3 py-2.5 sm:px-4">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Volver a la bandeja"
        >
          <Link to={backTo}>
            <ArrowLeft />
          </Link>
        </Button>
        {product ? (
          <Link
            to={productPath(product)}
            className="w-14 shrink-0 overflow-hidden rounded-md"
            tabIndex={-1}
            aria-hidden="true"
          >
            <ProductPhoto cover={product.cover} alt="" sizes="56px" />
          </Link>
        ) : (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
            <Package className="size-5" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {staff && conversation.customer ? `${conversation.customer.display_name} · ` : ""}
            {conversation.subject}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {product ? (
              <Link to={productPath(product)} className="hover:underline">
                {product.price ? formatPrice(product.price) : "Ver producto"}
              </Link>
            ) : conversation.order_code ? (
              <Link
                to={
                  staff
                    ? adminOrderPath(conversation.order_code)
                    : orderPath(conversation.order_code)
                }
                className="hover:underline"
              >
                Ver pedido {conversation.order_code}
              </Link>
            ) : staff && conversation.customer ? (
              conversation.customer.email
            ) : (
              "Equipo de la tienda"
            )}
          </p>
        </div>
        {actions}
      </div>
      {thread.loading ? (
        <div className="flex flex-1 items-center justify-center text-primary">
          <Spinner className="[&_svg]:size-7" />
        </div>
      ) : thread.error ? (
        <ErrorState className="m-4" onRetry={() => window.location.reload()} />
      ) : (
        <MessageList
          messages={thread.messages}
          hasOlder={thread.hasOlder}
          loadingOlder={thread.loadingOlder}
          onLoadOlder={() => void thread.loadOlder()}
          onRetry={(m) => void thread.send(m.body, m.localId).catch(() => undefined)}
          showAuthors={staff}
        />
      )}
      <Composer
        showQuickReplies={!staff && thread.messages.length === 0}
        onSend={(text) =>
          void thread.send(text).catch((err: unknown) => toast.error(errorMessage(err)))
        }
      />
    </>
  );
}
