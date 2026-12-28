import { useMutation } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/auth-context";
import { api } from "@/lib/api";
import type { Schemas, TokenOut, UserMe } from "@/types";

type RegisterIn = Schemas["RegisterIn"];
type LoginIn = Schemas["LoginIn"];
type UserUpdate = Schemas["UserUpdate"];
type ChangePasswordIn = Schemas["ChangePasswordIn"];

export function useLogin() {
  const { setSession } = useAuth();
  return useMutation({
    mutationFn: (body: LoginIn) =>
      api<TokenOut>("/auth/login", { method: "POST", body, skipRefresh: true }),
    onSuccess: setSession,
  });
}

export function useRegister() {
  const { setSession } = useAuth();
  return useMutation({
    mutationFn: (body: RegisterIn) =>
      api<TokenOut>("/auth/register", { method: "POST", body, skipRefresh: true }),
    onSuccess: setSession,
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) =>
      api<void>("/auth/forgot-password", { method: "POST", body: { email }, skipRefresh: true }),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (body: { token: string; new_password: string }) =>
      api<void>("/auth/reset-password", { method: "POST", body, skipRefresh: true }),
  });
}

export function verifyEmail(token: string) {
  return api<void>("/auth/verify-email", { method: "POST", body: { token }, skipRefresh: true });
}

export function useResendVerification() {
  return useMutation({
    mutationFn: () => api<void>("/auth/resend-verification", { method: "POST" }),
  });
}

export function useUpdateProfile() {
  const { setUser } = useAuth();
  return useMutation({
    mutationFn: (body: UserUpdate) => api<UserMe>("/users/me", { method: "PATCH", body }),
    onSuccess: setUser,
  });
}

export function useChangePassword() {
  const { setSession } = useAuth();
  return useMutation({
    mutationFn: (body: ChangePasswordIn) =>
      api<TokenOut>("/users/me/password", { method: "POST", body }),
    onSuccess: setSession,
  });
}

export function useLogoutAll() {
  const { logout } = useAuth();
  return useMutation({
    mutationFn: () => api<void>("/auth/logout-all", { method: "POST" }),
    onSuccess: () => logout(),
  });
}

export function useDeleteAccount() {
  const { logout } = useAuth();
  return useMutation({
    mutationFn: (password: string) =>
      api<void>("/users/me", { method: "DELETE", body: { password } }),
    onSuccess: () => logout(),
  });
}

export async function fetchMe(): Promise<UserMe> {
  return api<UserMe>("/users/me");
}
