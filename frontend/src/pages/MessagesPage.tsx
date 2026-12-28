import { MessagesSquare, ShieldCheck, Store } from "lucide-react";
import { useState } from "react";

import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { MarkSoldDialog } from "@/features/sales/MarkSoldDialog";
import { toast } from "sonner";
import { useParams } from "react-router";

import { ErrorState, Spinner } from "@/components/common/States";
import {
  useConversation,
  useConversations,
  useOfferAction,
  useRefreshChat,
} from "@/features/chat/api";
import { Composer } from "@/features/chat/components/Composer";
import { ConversationList } from "@/features/chat/components/ConversationList";
import { MessageList } from "@/features/chat/components/MessageList";
import { ThreadHeader } from "@/features/chat/components/ThreadHeader";
import { useThread } from "@/features/chat/useThread";
import { ReportDialog } from "@/features/reports/ReportDialog";
import { errorMessage } from "@/lib/api";
import { SAFETY_NOTICE } from "@/lib/constants";
import { cn } from "@/lib/utils";
import NotFoundPage from "@/pages/NotFoundPage";

function Thread({ conversationId }: { conversationId: number }) {
  const conversation = useConversation(conversationId);
  const thread = useThread(conversationId);
  const offerAction = useOfferAction();
  const refreshChat = useRefreshChat();
  const [selling, setSelling] = useState(false);
  const [reportingMessage, setReportingMessage] = useState<number | null>(null);

  if (
    thread.error === "not_found" ||
    (conversation.error && "status" in conversation.error && conversation.error.status === 404)
  ) {
    return <NotFoundPage />;
  }
  if (conversation.isPending || thread.loading) {
    return (
      <div className="flex flex-1 items-center justify-center text-primary">
        <Spinner className="[&_svg]:size-7" />
      </div>
    );
  }
  if (conversation.isError || thread.error) {
    return <ErrorState className="m-4" onRetry={() => window.location.reload()} />;
  }
  const conv = conversation.data;

  function afterChange() {
    void conversation.refetch();
    void thread.pull();
    refreshChat(conversationId);
  }

  async function onOfferAction(offerId: number, action: "accept" | "reject" | "withdraw") {
    try {
      await offerAction.mutateAsync({ offerId, action });
      const msg = {
        accept: "Aceptaste la oferta. La publicación quedó reservada.",
        reject: "Rechazaste la oferta.",
        withdraw: "Retiraste tu oferta.",
      };
      toast.success(msg[action]);
      afterChange();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <>
      <title>{`Mensajes · ${conv.other_party.display_name} · Ecológica`}</title>
      <ThreadHeader
        conversation={conv}
        onChanged={afterChange}
        extraActions={
          conv.permissions.can_mark_sold ? (
            <DropdownMenuItem onSelect={() => setSelling(true)}>
              <Store aria-hidden="true" /> Marcar como vendida a {conv.other_party.display_name}
            </DropdownMenuItem>
          ) : null
        }
      />
      {selling ? (
        <MarkSoldDialog
          open
          onOpenChange={(open) => !open && setSelling(false)}
          listingId={conv.listing.id}
          listingTitle={conv.listing.title ?? ""}
          price={conv.listing.price}
          defaultBuyerId={conv.other_party.id}
          onSold={afterChange}
        />
      ) : null}
      <div className="flex items-center gap-2 border-b bg-secondary/50 px-4 py-2 text-xs text-secondary-foreground">
        <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
        {SAFETY_NOTICE}
      </div>
      <MessageList
        messages={thread.messages}
        role={conv.role}
        hasOlder={thread.hasOlder}
        loadingOlder={thread.loadingOlder}
        onLoadOlder={() => void thread.loadOlder()}
        onRetry={(m) => void thread.send(m.body, m.localId).catch(() => undefined)}
        onOfferAction={(id, action) => void onOfferAction(id, action)}
        offerBusy={offerAction.isPending}
        onReport={setReportingMessage}
      />
      {reportingMessage ? (
        <ReportDialog
          open
          onOpenChange={(open) => !open && setReportingMessage(null)}
          targetType="message"
          targetId={reportingMessage}
          targetLabel={<>un mensaje de {conv.other_party.display_name}</>}
        />
      ) : null}
      <Composer
        disabled={!conv.permissions.can_send}
        disabledReason="Esta publicación ya no está disponible o la cuenta no está activa. Puedes leer el historial."
        showQuickReplies={conv.role === "buyer" && thread.messages.length <= 1}
        onSend={(text) =>
          void thread.send(text).catch((err: unknown) => toast.error(errorMessage(err)))
        }
      />
    </>
  );
}

export default function MessagesPage() {
  const { id } = useParams();
  const conversationId = id ? Number(id) : null;
  const list = useConversations();

  if (id && !(conversationId && Number.isInteger(conversationId))) return <NotFoundPage />;

  return (
    <div className="container-page py-4 md:py-8">
      <title>Mensajes · Ecológica</title>
      <h1
        className={cn("mb-4 text-2xl font-bold md:text-3xl", conversationId && "hidden md:block")}
      >
        Mensajes
      </h1>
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
            <Thread key={conversationId} conversationId={conversationId} />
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
