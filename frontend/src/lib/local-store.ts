import { useSyncExternalStore } from "react";

/**
 * Estado pequeño guardado en localStorage, compartido entre componentes y pestañas.
 * `parse` valida lo leído: un valor viejo o corrupto nunca rompe la app.
 */
export function createLocalStore<T>(key: string, fallback: T, parse: (raw: unknown) => T) {
  let value: T = read();
  const listeners = new Set<() => void>();

  function read(): T {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? parse(JSON.parse(raw)) : fallback;
    } catch {
      return fallback;
    }
  }

  function emit() {
    for (const listener of listeners) listener();
  }

  function set(next: T | ((prev: T) => T)) {
    value = typeof next === "function" ? (next as (prev: T) => T)(value) : next;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Modo privado o cuota llena: se mantiene en memoria.
    }
    emit();
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) {
        value = read();
        emit();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  function useValue(): T {
    return useSyncExternalStore(
      subscribe,
      () => value,
      () => fallback,
    );
  }

  return { get: () => value, set, useValue };
}
