const KEY = "eco:recent-searches";
const MAX = 6;

export function getRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string").slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(q: string): void {
  const term = q.trim();
  if (!term) return;
  const next = [term, ...getRecentSearches().filter((s) => s.toLowerCase() !== term.toLowerCase())];
  try {
    localStorage.setItem(KEY, JSON.stringify(next.slice(0, MAX)));
  } catch {
    // almacenamiento lleno o bloqueado: no es crítico
  }
}

export function clearRecentSearches(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignorar
  }
}
