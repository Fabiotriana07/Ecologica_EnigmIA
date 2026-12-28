import { useCallback, useEffect, useRef, useState } from "react";

import { markConversationRead, useRefreshChat } from "@/features/chat/api";
import { api, ApiError, errorMessage } from "@/lib/api";
import type { ChatMessage } from "@/types";

export interface ThreadMessage extends ChatMessage {
  /** Solo en mensajes optimistas: estado del envío. */
  local?: "sending" | "failed";
  localId?: string;
}

const POLL_MS = 4000;
const PAGE = 30;

export function useThread(conversationId: number | null) {
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const refreshChat = useRefreshChat();
  const lastIdRef = useRef(0);
  const readTimer = useRef<number | undefined>(undefined);

  const scheduleRead = useCallback(
    (id: number) => {
      window.clearTimeout(readTimer.current);
      readTimer.current = window.setTimeout(() => {
        markConversationRead(id)
          .then(() => refreshChat(id))
          .catch(() => undefined);
      }, 600);
    },
    [refreshChat],
  );

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setMessages((current) => {
      const known = new Set(current.filter((m) => m.id > 0).map((m) => m.id));
      const fresh = incoming.filter((m) => !known.has(m.id));
      if (!fresh.length) return current;
      return [...current, ...fresh];
    });
    lastIdRef.current = Math.max(lastIdRef.current, ...incoming.map((m) => m.id));
  }, []);

  // Carga inicial
  useEffect(() => {
    if (conversationId === null) return;
    let cancelled = false;
    lastIdRef.current = 0;
    api<ChatMessage[]>(`/conversations/${conversationId}/messages`, { query: { limit: PAGE } })
      .then((rows) => {
        if (cancelled) return;
        setMessages(rows);
        setHasOlder(rows.length === PAGE);
        lastIdRef.current = rows.at(-1)?.id ?? 0;
        setError(null);
        setLoading(false);
        scheduleRead(conversationId);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError && err.status === 404 ? "not_found" : errorMessage(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
      setMessages([]);
      setLoading(true);
      setError(null);
    };
  }, [conversationId, scheduleRead]);

  /**
   * Vuelve a pedir los mensajes recientes y actualiza los que ya estaban (p. ej. el estado de
   * una oferta que pasó de pendiente a aceptada) además de agregar los nuevos.
   */
  const pull = useCallback(async () => {
    if (conversationId === null) return;
    const rows = await api<ChatMessage[]>(`/conversations/${conversationId}/messages`, {
      query: { limit: 50 },
    });
    const byId = new Map(rows.map((m) => [m.id, m]));
    setMessages((current) => {
      const updated = current.map((m) => (m.id > 0 && byId.has(m.id) ? byId.get(m.id)! : m));
      const known = new Set(updated.map((m) => m.id));
      return [...updated, ...rows.filter((m) => !known.has(m.id))];
    });
    if (rows.length) lastIdRef.current = Math.max(lastIdRef.current, ...rows.map((m) => m.id));
  }, [conversationId]);

  // Sondeo de mensajes nuevos
  useEffect(() => {
    if (conversationId === null) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || lastIdRef.current === 0) return;
      api<ChatMessage[]>(`/conversations/${conversationId}/messages`, {
        query: { after_id: lastIdRef.current },
      })
        .then((rows) => {
          if (!rows.length) return;
          merge(rows);
          if (rows.some((m) => !m.is_mine)) scheduleRead(conversationId);
          if (rows.some((m) => m.kind !== "text")) {
            // Un evento de oferta o reserva puede cambiar mensajes anteriores.
            refreshChat(conversationId);
            void pull().catch(() => undefined);
          }
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [conversationId, merge, scheduleRead, refreshChat, pull]);

  useEffect(() => () => window.clearTimeout(readTimer.current), []);

  const loadOlder = useCallback(async () => {
    if (conversationId === null || loadingOlder) return;
    const first = messages.find((m) => m.id > 0);
    if (!first) return;
    setLoadingOlder(true);
    try {
      const rows = await api<ChatMessage[]>(`/conversations/${conversationId}/messages`, {
        query: { before_id: first.id, limit: PAGE },
      });
      setMessages((current) => [...rows, ...current]);
      setHasOlder(rows.length === PAGE);
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, loadingOlder, messages]);

  const send = useCallback(
    async (body: string, retryOf?: string) => {
      if (conversationId === null) return;
      const localId = retryOf ?? crypto.randomUUID();
      const optimistic: ThreadMessage = {
        id: -Date.now(),
        conversation_id: conversationId,
        sender_id: null,
        kind: "text",
        body,
        offer: null,
        created_at: new Date().toISOString(),
        is_mine: true,
        local: "sending",
        localId,
      };
      setMessages((current) =>
        retryOf
          ? current.map((m) => (m.localId === retryOf ? optimistic : m))
          : [...current, optimistic],
      );
      try {
        const saved = await api<ChatMessage>(`/conversations/${conversationId}/messages`, {
          method: "POST",
          body: { body },
        });
        setMessages((current) => {
          const withoutDup = current.filter((m) => m.id !== saved.id);
          return withoutDup.map((m) => (m.localId === localId ? saved : m));
        });
        lastIdRef.current = Math.max(lastIdRef.current, saved.id);
        refreshChat(conversationId);
      } catch (err) {
        setMessages((current) =>
          current.map((m) => (m.localId === localId ? { ...m, local: "failed" } : m)),
        );
        throw err;
      }
    },
    [conversationId, refreshChat],
  );

  return { messages, loading, error, hasOlder, loadingOlder, loadOlder, send, pull };
}
