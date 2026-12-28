import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** Evita redirecciones abiertas: solo acepta rutas internas. */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next) return fallback;
  try {
    const decoded = decodeURIComponent(next);
    if (decoded.startsWith("/") && !decoded.startsWith("//") && !decoded.startsWith("/\\")) {
      return decoded;
    }
  } catch {
    // valor mal formado
  }
  return fallback;
}
