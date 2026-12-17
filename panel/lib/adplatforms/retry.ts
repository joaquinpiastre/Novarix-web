// Reintentos con espera creciente para errores pasajeros de Meta y Google
// (límite de pedidos, caída momentánea). Los errores de datos o permisos no
// se reintentan: se muestran.

export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  isTransient: (err: unknown) => boolean;
  /** Para tests. */
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions): Promise<T> {
  const retries = opts.retries ?? 3;
  const base = opts.baseDelayMs ?? 2000;
  const sleep = opts.sleep ?? defaultSleep;
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= retries || !opts.isTransient(err)) throw err;
      // 2s, 6s, 18s (+ un poco de azar para no sincronizar reintentos)
      const wait = base * 3 ** attempt + Math.floor(Math.random() * 500);
      attempt++;
      await sleep(wait);
    }
  }
}
