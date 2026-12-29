import { MessagesSquare, Plus } from "lucide-react";
import { useParams } from "react-router";

import { ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { useConversation, useConversations } from "@/features/chat/api";
import { AskStoreDialog } from "@/features/chat/components/AskStoreDialog";
import { ConversationList } from "@/features/chat/components/ConversationList";
import { ThreadView } from "@/features/chat/components/ThreadView";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import NotFoundPage from "@/pages/NotFoundPage";

function Thread({ id }: { id: number }) {
  const conversation = useConversation(id);
  if (conversation.isPending) {
    return (
      <div className="flex flex-1 items-center justify-center text-primary">
        <Spinner className="[&_svg]:size-7" />
      </div>
    );
  }
  if (conversation.isError) {
    if (conversation.error instanceof ApiError && conversation.error.status === 404) {
      return <NotFoundPage />;
    }
    return <ErrorState className="m-4" onRetry={() => conversation.refetch()} />;
  }
  return <ThreadView conversation={conversation.data} backTo="/mensajes" />;
}

export default function MessagesPage() {
  const { id } = useParams();
  const conversationId = id ? Number(id) : null;
  const list = useConversations();

  if (id && !(conversationId && Number.isInteger(conversationId))) return <NotFoundPage />;

  return (
    <div className="container-page py-4 md:py-8">
      <title>Mensajes · Ecológica</title>
      <div
        className={cn(
          "mb-4 flex items-center justify-between gap-3",
          conversationId && "hidden md:flex",
        )}
      >
        <h1 className="text-2xl font-bold md:text-3xl">Mensajes con la tienda</h1>
        <AskStoreDialog
          trigger={(open) => (
            <Button onClick={open}>
              <Plus aria-hidden="true" /> Nueva consulta
            </Button>
          )}
        />
      </div>
      <div className="grid h-[calc(100dvh-9.5rem-env(safe-area-inset-bottom))] overflow-hidden rounded-xl border bg-card shadow-(--shadow-card) md:h-[calc(100dvh-13rem)] md:grid-cols-[340px_minmax(0,1fr)]">
        <aside
          className={cn(
            "min-h-0 overflow-y-auto border-r",
            conversationId ? "hidden md:block" : "block",
          )}
          aria-label="Bandeja"
        >
          {list.isError ? (
            <ErrorState className="m-4" onRetry={() => list.refetch()} />
          ) : (
            <ConversationList items={list.data?.items} loading={list.isPending} />
          )}
        </aside>
        <section
          className={cn(
            "min-h-0 flex-col bg-background/60",
            conversationId ? "flex" : "hidden md:flex",
          )}
        >
          {conversationId ? (
            <Thread key={conversationId} id={conversationId} />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
              <MessagesSquare
                className="size-12 text-primary/40"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <p className="max-w-xs text-sm">Elige una conversación para leerla y responder.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
