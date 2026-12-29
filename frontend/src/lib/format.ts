import { formatDistanceToNowStrict } from "date-fns";
import { es } from "date-fns/locale";

export const TIMEZONE = "America/Bogota";

const priceFormatter = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

/** 450000 → "$ 450.000" (con espacio normal para que no se parta raro en las tarjetas). */
export function formatPrice(value: number): string {
  return priceFormatter.format(value).replace(/\u00a0/g, " ");
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

/** "hace 2 horas" */
export function formatRelative(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  const diffMs = Date.now() - d.getTime();
  if (diffMs >= 0 && diffMs < 60_000) return "hace un momento";
  return formatDistanceToNowStrict(d, { addSuffix: true, locale: es });
}

/** "20 de diciembre de 2026" en hora de Colombia */
export function formatDate(date: string | Date, opts: Intl.DateTimeFormatOptions = {}): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: TIMEZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
    ...opts,
  }).format(d);
}

export function formatTime(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

/** Deja solo dígitos: "1.250.000" → 1250000 */
export function parseDigits(value: string): number | null {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits) : null;
}

/** 1250000 → "1.250.000" para inputs de precio */
export function formatThousands(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "";
  return new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(value);
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`;
}

/** −15 % cuando hay precio antes. */
export function discountPercent(price: number | null, compareAt: number | null | undefined) {
  if (!price || !compareAt || compareAt <= price) return null;
  return Math.round((1 - price / compareAt) * 100);
}
