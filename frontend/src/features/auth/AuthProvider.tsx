import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { AuthContext, type AuthContextValue, type AuthStatus } from "@/features/auth/auth-context";
import { api, onSessionExpired, refreshSession, tokenStore } from "@/lib/api";
import type { TokenOut, UserMe } from "@/types";

interface State {
  status: AuthStatus;
  user: UserMe | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>({ status: "loading", user: null });

  useEffect(() => {
    let cancelled = false;
    // Restaura la sesión con la cookie de refresh, solo si el indicador dice que hay una.
    const hasSessionHint = document.cookie.split("; ").some((c) => c === "eco_session=1");
    const restore = hasSessionHint ? refreshSession() : Promise.resolve(null);
    restore.then((payload) => {
      if (cancelled) return;
      setState(
        payload
          ? { status: "authenticated", user: payload.user as UserMe }
          : { status: "anonymous", user: null },
      );
    });
    onSessionExpired(() => {
      tokenStore.set(null);
      setState({ status: "anonymous", user: null });
    });
    return () => {
      cancelled = true;
      onSessionExpired(null);
    };
  }, []);

  const setSession = useCallback((payload: TokenOut) => {
    tokenStore.set(payload.access_token);
    setState({ status: "authenticated", user: payload.user });
  }, []);

  const setUser = useCallback((user: UserMe) => {
    setState((prev) => ({ ...prev, user }));
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST", skipRefresh: true });
    } catch {
      // Aunque falle la red, la sesión local se cierra.
    }
    tokenStore.set(null);
    queryClient.clear();
    setState({ status: "anonymous", user: null });
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, setSession, setUser, logout }),
    [state, setSession, setUser, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
