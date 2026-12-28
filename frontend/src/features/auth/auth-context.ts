import { createContext, useContext } from "react";

import type { TokenOut, UserMe } from "@/types";

export type AuthStatus = "loading" | "authenticated" | "anonymous";

export interface AuthContextValue {
  status: AuthStatus;
  user: UserMe | null;
  /** Guarda la sesión que devuelve login, registro o cambio de contraseña. */
  setSession: (payload: TokenOut) => void;
  setUser: (user: UserMe) => void;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
