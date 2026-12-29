import { CheckCheck, MessagesSquare, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router";
import { toast } from "sonner";

import { ErrorState, Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import {
  adminApi,
  useAdminAction,
  useAdminConversation,
  useAdminInbox,
} from "@/features/admin/api";
import { FilterTabs, SearchInput } from "@/features/admin/components";
import { ConversationList } from "@/features/chat/components/ConversationList";
import { ThreadView } from "@/features/chat/components/ThreadView";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

function Thread({ id }: { id: number }) {
  const conversation = useAdminConversation(id);
  const setStatus = useAdminAction(adminApi.setConversationStatus);
  if (conversation.isPending) {
    return (
      <div className="flex flex-1 items-center justify-center text-primary">
        <Spinner className="[&_svg]:size-7" />
      </div>
    );
  }
  if (conversation.isError)
    return <ErrorState className="m-4" onRetry={() => conversation.refetch()} />;
  const c = conversation.data;
  const closed = c.status === "closed";
  return (
    <ThreadView
      conversation={c}
      staff
      backTo="/admin/mensajes"
      actions={
        <Button
          size="sm"
          variant="outline"
          disabled={setStatus.isPending}
          onClick={() =>
            setStatus.mutate(
              { id: c.id, value: closed ? "open" : "closed" },
              {
                onSuccess: () =>
                  toast.success(closed ? "Conversación reabierta" : "Conversación cerrada"),
                onError: (err) => toast.error(errorMessage(err)),
              },
            )
          }
        >
          {closed ? <RotateCcw aria-hidden="true" /> : <CheckCheck aria-hidden="true" />}
          <span className="hidden sm:inline">{closed ? "Reabrir" : "Cerrar"}</span>
        </Button>
      }
    />
  );
}

export default function AdminMessagesPage() {
  const { id } = useParams();
  const conversationId = id ? Number(id) : null;
  const [filter, setFilter] = useState<"unread" | "open" | "closed" | "">("open");
  const [q, setQ] = useState("");
  const inbox = useAdminInbox({
    status: filter === "open" || filter === "closed" ? filter : undefined,
    unread: filter === "unread" || undefined,
    q: q || undefined,
    page_size: 50,
  });

  return (
    <div className="space-y-4">
      <title>Mensajes · Panel</title>
      <div className={cn(conversationId && "hidden md:block")}>
        <h1 className="text-2xl font-bold md:text-3xl">Mensajes</h1>
        <p className="mt-1 text-muted-foreground">Responde las preguntas de los clientes.</p>
      </div>
      <div
        className={cn(
          "flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between",
          conversationId && "hidden md:flex",
        )}
      >
        <FilterTabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: "open", label: "Abiertas" },
            { value: "unread", label: "Sin responder" },
            { value: "closed", label: "Cerradas" },
            { value: "", label: "Todas" },
          ]}
        />
        <SearchInput value={q} onSearch={setQ} placeholder="Cliente, correo o asunto" />
      </div>
      <div className="grid h-[calc(100dvh-16rem)] min-h-[28rem] overflow-hidden rounded-xl border bg-card shadow-(--shadow-card) md:grid-cols-[320px_minmax(0,1fr)]">
        <aside
          className={cn(
            "min-h-0 overflow-y-auto border-r",
            conversationId ? "hidden md:block" : "block",
          )}
          aria-label="Bandeja"
        >
          {inbox.isError ? (
            <ErrorState className="m-4" onRetry={() => inbox.refetch()} />
          ) : (
            <ConversationList
              items={inbox.data?.items}
              loading={inbox.isPending}
              basePath="/admin/mensajes"
              staff
            />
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
              <p className="max-w-xs text-sm">Elige una conversación para responder.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
