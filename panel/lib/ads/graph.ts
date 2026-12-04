import "server-only";
import { GRAPH_BASE, MetaApiError } from "@/lib/meta/client";

// Escrituras en la Marketing API (crear campañas, cambiar estado/presupuesto).
// Los parametros con objetos (targeting, object_story_spec...) van como JSON
// dentro del form, como pide la Graph API.

export class MetaWriteError extends MetaApiError {
  constructor(
    message: string,
    code?: number,
    subcode?: number,
    /** Mensaje pensado para la persona (error_user_msg), si Meta lo manda. */
    public userMessage?: string
  ) {
    super(message, code, subcode);
    this.name = "MetaWriteError";
  }
}

type ParamValue = unknown;

function encode(params: Record<string, ParamValue>): URLSearchParams {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    body.set(k, typeof v === "object" ? JSON.stringify(v) : String(v));
  }
  return body;
}

interface GraphErrorBody {
  error?: { message?: string; code?: number; error_subcode?: number; error_user_title?: string; error_user_msg?: string };
}

export async function metaPost<T = { id?: string; success?: boolean }>(
  path: string,
  accessToken: string,
  params: Record<string, ParamValue> = {}
): Promise<T> {
  const body = encode({ ...params, access_token: accessToken, locale: "es_LA" });
  const res = await fetch(`${GRAPH_BASE}/${path.replace(/^\//, "")}`, {
    method: "POST",
    body,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & GraphErrorBody;
  if (!res.ok || json.error) {
    const e = json.error ?? {};
    const userMessage = [e.error_user_title, e.error_user_msg].filter(Boolean).join(": ") || undefined;
    throw new MetaWriteError(e.message ?? `Error de Meta (HTTP ${res.status})`, e.code, e.error_subcode, userMessage);
  }
  return json;
}

/** Mensaje en castellano para mostrar (sin tokens ni detalles internos). */
export function metaErrorText(err: unknown): string {
  if (err instanceof MetaWriteError || err instanceof MetaApiError) {
    const code = err.code;
    if (code === 190) return "La conexión con Facebook venció. Reconectá Facebook en la pestaña Métricas del cliente.";
    if (code === 10 || code === 200 || code === 294 || (code != null && code >= 200 && code < 300)) {
      const user = err instanceof MetaWriteError ? err.userMessage : undefined;
      return user
        ? `Meta no dio permiso: ${user}`
        : "Falta permiso para crear anuncios. Reconectá Facebook en la pestaña Métricas del cliente y aceptá el permiso de administrar anuncios.";
    }
    if (code === 4 || code === 17 || code === 613 || code === 80004) return "Meta está limitando los pedidos por ahora. Se reintenta en unos minutos.";
    const user = err instanceof MetaWriteError ? err.userMessage : undefined;
    return user ? `Meta: ${user}` : `Meta: ${err.message}`;
  }
  return err instanceof Error ? err.message : String(err);
}

/** Errores pasajeros (limite de pedidos, caida momentanea): vale la pena reintentar. */
export function isTransientMetaError(err: unknown): boolean {
  if (!(err instanceof MetaApiError)) return false;
  return err.code === 1 || err.code === 2 || err.code === 4 || err.code === 17 || err.code === 613 || err.code === 80004;
}
