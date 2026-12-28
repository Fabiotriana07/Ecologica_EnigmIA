import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api, ApiError, onSessionExpired, tokenStore } from "@/lib/api";
import { safeNext } from "@/lib/utils";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("api: refresh compartido", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    tokenStore.set("viejo");
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    tokenStore.set(null);
    onSessionExpired(null);
  });

  it("refresca una sola vez para varias peticiones con token vencido y reintenta", async () => {
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 10));
        return json(200, { access_token: "nuevo", token_type: "bearer", user: {} });
      }
      const auth = (init?.headers as Record<string, string>)?.Authorization;
      if (auth === "Bearer nuevo") return json(200, { ok: true, url });
      return json(401, { error: { code: "TOKEN_EXPIRED", message: "Tu sesión expiró." } });
    });

    const [a, b] = await Promise.all([api<{ ok: boolean }>("/a"), api<{ ok: boolean }>("/b")]);
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(refreshCalls).toBe(1);
    expect(tokenStore.get()).toBe("nuevo");
  });

  it("si el refresh falla, avisa que la sesión expiró y lanza ApiError", async () => {
    const expired = vi.fn();
    onSessionExpired(expired);
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith("/auth/refresh")) {
        return json(401, {
          error: { code: "UNAUTHENTICATED", message: "Necesitas iniciar sesión." },
        });
      }
      return json(401, { error: { code: "TOKEN_EXPIRED", message: "Tu sesión expiró." } });
    });

    await expect(api("/privado")).rejects.toBeInstanceOf(ApiError);
    expect(expired).toHaveBeenCalledTimes(1);
    expect(tokenStore.get()).toBeNull();
  });

  it("convierte errores de red en ApiError legible", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const err = await api("/x").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).isNetwork).toBe(true);
    expect((err as ApiError).message).toMatch(/No pudimos conectarnos/);
  });

  it("expone los errores de campo del backend", async () => {
    fetchMock.mockResolvedValue(
      json(422, {
        error: {
          code: "VALIDATION_ERROR",
          message: "Revisa los campos marcados.",
          fields: { email: "Ingresa un correo válido." },
        },
      }),
    );
    const err = (await api("/x", { method: "POST", body: {} }).catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(err.status).toBe(422);
    expect(err.fields.email).toBe("Ingresa un correo válido.");
  });
});

describe("safeNext", () => {
  it("acepta solo rutas internas", () => {
    expect(safeNext("/cuenta")).toBe("/cuenta");
    expect(safeNext(encodeURIComponent("/p/12?x=1"))).toBe("/p/12?x=1");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext("/\\evil.com")).toBe("/");
    expect(safeNext(null, "/inicio")).toBe("/inicio");
    expect(safeNext("%E0%A4%A")).toBe("/");
  });
});
