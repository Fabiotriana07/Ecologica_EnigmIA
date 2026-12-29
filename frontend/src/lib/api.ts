import { API_BASE } from "@/lib/constants";

/** Error de la API con el sobre estándar del backend (ESPECIFICACION.md §6.1). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;
  readonly requestId?: string;

  constructor(opts: {
    status: number;
    code: string;
    message: string;
    fields?: Record<string, string>;
    requestId?: string;
  }) {
    super(opts.message);
    this.name = "ApiError";
    this.status = opts.status;
    this.code = opts.code;
    this.fields = opts.fields ?? {};
    this.requestId = opts.requestId;
  }

  get isNetwork() {
    return this.status === 0;
  }
}

const NETWORK_MESSAGE = "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.";

export function errorMessage(
  err: unknown,
  fallback = "Algo salió mal. Inténtalo de nuevo.",
): string {
  if (err instanceof ApiError) return err.message;
  return fallback;
}

// --- Sesión ---------------------------------------------------------------------------------
// El access token vive solo en memoria. El refresh token es una cookie HttpOnly.

export interface AuthPayload {
  access_token: string;
  token_type: string;
  user: unknown;
}

let accessToken: string | null = null;
let sessionExpiredHandler: (() => void) | null = null;
let refreshInFlight: Promise<AuthPayload | null> | null = null;

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => {
    accessToken = token;
  },
};

export function onSessionExpired(handler: (() => void) | null) {
  sessionExpiredHandler = handler;
}

/** Un solo refresh compartido entre peticiones simultáneas. */
export function refreshSession(): Promise<AuthPayload | null> {
  refreshInFlight ??= fetch(`${API_BASE}/auth/refresh`, {
    method: "POST",
    credentials: "include",
    headers: { Accept: "application/json" },
  })
    .then(async (res) => (res.ok ? ((await res.json()) as AuthPayload) : null))
    .catch(() => null)
    .then((payload) => {
      accessToken = payload?.access_token ?? null;
      return payload;
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

// --- Peticiones -----------------------------------------------------------------------------

type QueryValue = string | number | boolean | null | undefined | (string | number)[];

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  formData?: FormData;
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
  /** No intentar refrescar la sesión ante un 401 (lo usan los endpoints de auth). */
  skipRefresh?: boolean;
  /** "text" devuelve el cuerpo sin interpretar (p. ej. un CSV). */
  responseType?: "json" | "text";
}

export function buildQuery(query?: Record<string, QueryValue>): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      if (value.length) params.set(key, value.join(","));
    } else {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

async function toApiError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // respuesta sin JSON
  }
  const err = (body as { error?: Record<string, unknown> } | null)?.error;
  return new ApiError({
    status: res.status,
    code: typeof err?.code === "string" ? err.code : "HTTP_ERROR",
    message:
      typeof err?.message === "string"
        ? err.message
        : res.status >= 500
          ? "Algo salió mal de nuestro lado. Inténtalo de nuevo en un momento."
          : "No pudimos procesar la solicitud.",
    fields: (err?.fields as Record<string, string> | undefined) ?? {},
    requestId: typeof err?.request_id === "string" ? err.request_id : undefined,
  });
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const url = `${API_BASE}${path}${buildQuery(opts.query)}`;

  const send = () => {
    const headers: Record<string, string> = {
      Accept: opts.responseType === "text" ? "*/*" : "application/json",
    };
    let body: BodyInit | undefined;
    if (opts.formData) {
      body = opts.formData;
    } else if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.body);
    }
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    return fetch(url, {
      method: opts.method ?? "GET",
      headers,
      body,
      signal: opts.signal,
      credentials: "include",
    });
  };

  let res: Response;
  try {
    const hadToken = Boolean(accessToken);
    res = await send();
    if (res.status === 401 && !opts.skipRefresh) {
      const code = (await res
        .clone()
        .json()
        .catch(() => null)) as { error?: { code?: string } } | null;
      const shouldRefresh = code?.error?.code === "TOKEN_EXPIRED" || hadToken;
      if (shouldRefresh) {
        const refreshed = await refreshSession();
        if (refreshed) {
          res = await send();
        } else {
          sessionExpiredHandler?.();
        }
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError({ status: 0, code: "NETWORK_ERROR", message: NETWORK_MESSAGE });
  }

  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (opts.responseType === "text") return text as T;
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Subida con progreso (XHR), para fotos. Refresca la sesión una vez si hace falta. */
export function uploadWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (fraction: number) => void,
  method: "POST" | "PUT" = "POST",
): Promise<T> {
  const attempt = () =>
    new Promise<{ status: number; body: string }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, `${API_BASE}${path}`);
      xhr.withCredentials = true;
      xhr.setRequestHeader("Accept", "application/json");
      if (accessToken) xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress?.(e.loaded / e.total);
      };
      xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
      xhr.onerror = () =>
        reject(new ApiError({ status: 0, code: "NETWORK_ERROR", message: NETWORK_MESSAGE }));
      xhr.send(formData);
    });

  const parse = async (r: { status: number; body: string }): Promise<T> => {
    if (r.status >= 200 && r.status < 300) return (r.body ? JSON.parse(r.body) : undefined) as T;
    throw await toApiError(
      new Response(r.body || null, {
        status: r.status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  };

  return attempt().then(async (r) => {
    if (r.status === 401 && (await refreshSession())) return parse(await attempt());
    return parse(r);
  });
}

/** Aplica los errores de campo de la API a un formulario de React Hook Form. */
export function applyFieldErrors(
  err: unknown,
  setError: (name: never, error: { type: string; message: string }) => void,
): boolean {
  if (!(err instanceof ApiError) || !Object.keys(err.fields).length) return false;
  for (const [field, message] of Object.entries(err.fields)) {
    setError(field as never, { type: "server", message });
  }
  return true;
}
