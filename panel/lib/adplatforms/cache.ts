// Caché corto en memoria para las consultas en vivo a Meta y Google: evita
// pegarle a la API en cada recarga y choques con los límites de pedidos. El
// panel corre en un solo proceso (Railway), así que un Map alcanza. Si una
// consulta igual ya está en curso, se espera esa en vez de repetirla.

interface Entry {
  value: unknown;
  expires: number;
}

const DEFAULT_TTL_MS = 10 * 60_000;
const MAX_ENTRIES = 500;

declare global {
  // eslint-disable-next-line no-var
  var __adsCache: Map<string, Entry> | undefined;
  // eslint-disable-next-line no-var
  var __adsInflight: Map<string, Promise<unknown>> | undefined;
}

function store(): Map<string, Entry> {
  global.__adsCache ??= new Map();
  return global.__adsCache;
}

function inflight(): Map<string, Promise<unknown>> {
  global.__adsInflight ??= new Map();
  return global.__adsInflight;
}

export async function cached<T>(key: string, fn: () => Promise<T>, ttlMs = DEFAULT_TTL_MS): Promise<T> {
  const now = Date.now();
  const hit = store().get(key);
  if (hit && hit.expires > now) return hit.value as T;

  const running = inflight().get(key);
  if (running) return running as Promise<T>;

  const p = fn()
    .then((value) => {
      const s = store();
      if (s.size >= MAX_ENTRIES) {
        // Saca primero los vencidos; si no alcanza, los más viejos.
        for (const [k, v] of s) if (v.expires <= Date.now()) s.delete(k);
        while (s.size >= MAX_ENTRIES) s.delete(s.keys().next().value as string);
      }
      s.set(key, { value, expires: Date.now() + ttlMs });
      return value;
    })
    .finally(() => inflight().delete(key));
  inflight().set(key, p);
  return p;
}

/** Borra lo cacheado que empiece con el prefijo (ej: después de cambiar algo en una cuenta). */
export function invalidate(prefix: string): void {
  for (const k of store().keys()) if (k.startsWith(prefix)) store().delete(k);
}
