import "server-only";
import { query, queryOne } from "@/lib/db";
import { decrypt } from "@/lib/crypto/encryption";
import { metaGet, MetaApiError } from "@/lib/meta/client";
import { cached, invalidate } from "./cache";
import type { AdPlatform } from "./types";

// Cuentas publicitarias vinculadas a cada cliente y de dónde sale el acceso
// a cada una. Los tokens nunca salen de acá hacia el navegador.
// - Meta: el token cifrado de la conexión de Facebook del cliente
//   ("Conectar con Facebook", meta_connections).
// - Google: la cuenta administradora (MCC) de Novarix, con credenciales de entorno.

export type AdAccountAccess = "client_connection" | "mcc";

export interface AdAccountRow {
  id: string;
  client_id: string;
  platform: AdPlatform;
  external_id: string;
  name: string | null;
  currency: string | null;
  timezone: string | null;
  access: AdAccountAccess;
  meta_asset_id: string | null;
  meta_page_id: string | null;
  meta_page_name: string | null;
  meta_instagram_id: string | null;
  status: "ok" | "error";
  last_error: string | null;
  last_checked_at: string | null;
}

const COLUMNS = `id, client_id, platform, external_id, name, currency, timezone, access, meta_asset_id,
  meta_page_id, meta_page_name, meta_instagram_id, status, last_error, last_checked_at::text`;

export async function listClientAdAccounts(clientId: string): Promise<AdAccountRow[]> {
  return query<AdAccountRow>(`select ${COLUMNS} from ad_accounts where client_id = $1 order by platform, created_at`, [clientId]);
}

export async function getAdAccount(id: string): Promise<AdAccountRow | null> {
  return queryOne<AdAccountRow>(`select ${COLUMNS} from ad_accounts where id = $1`, [id]);
}

interface ConnectionRow {
  id: string;
  access_token: string;
  status: string;
  token_expires_at: string | null;
}

async function connectionFor(acc: Pick<AdAccountRow, "meta_asset_id" | "client_id">): Promise<ConnectionRow | null> {
  // La conexión por la que se eligió la cuenta; si no, la más nueva del cliente.
  if (acc.meta_asset_id) {
    const row = await queryOne<ConnectionRow>(
      `select c.id, c.access_token, c.status::text as status, c.token_expires_at::text as token_expires_at
       from meta_assets a join meta_connections c on c.id = a.connection_id where a.id = $1`,
      [acc.meta_asset_id]
    );
    if (row) return row;
  }
  return queryOne<ConnectionRow>(
    `select id, access_token, status::text as status, token_expires_at::text as token_expires_at
     from meta_connections where client_id = $1 order by created_at desc limit 1`,
    [acc.client_id]
  );
}

/** Token de Meta para operar la cuenta (descifrado, solo en el servidor). */
export async function metaTokenFor(acc: Pick<AdAccountRow, "meta_asset_id" | "client_id">): Promise<string> {
  const conn = await connectionFor(acc);
  if (!conn) throw new Error("El cliente no tiene Facebook conectado. Conectalo en la pestaña Métricas del cliente.");
  if (conn.token_expires_at && Date.parse(conn.token_expires_at) < Date.now()) {
    throw new Error("La conexión con Facebook del cliente venció. Reconectala en la pestaña Métricas.");
  }
  return decrypt(conn.access_token);
}

// ---------------------------------------------------------------------------
// Estado de la conexión de Facebook (permisos de escritura y vencimiento)

/** Permisos que necesita el módulo de campañas. */
export const META_ADS_PERMISSIONS = ["ads_read", "ads_management", "business_management"] as const;

export interface MetaConnectionHealth {
  connected: boolean;
  connectionId: string | null;
  /** null = no vence (token de usuario del sistema). */
  expiresAt: string | null;
  daysLeft: number | null;
  expired: boolean;
  /** Tiene ads_read: puede leer métricas de pauta. */
  canRead: boolean;
  /** Tiene ads_management: puede crear, pausar y cambiar presupuestos. */
  canWrite: boolean;
  missing: string[];
  error: string | null;
}

/** Días antes del vencimiento en los que se empieza a avisar. */
export const TOKEN_WARN_DAYS = 10;

export async function metaConnectionHealth(clientId: string, opts: { fresh?: boolean } = {}): Promise<MetaConnectionHealth> {
  const conn = await queryOne<ConnectionRow>(
    `select id, access_token, status::text as status, token_expires_at::text as token_expires_at
     from meta_connections where client_id = $1 order by created_at desc limit 1`,
    [clientId]
  );
  const empty: MetaConnectionHealth = {
    connected: false,
    connectionId: null,
    expiresAt: null,
    daysLeft: null,
    expired: false,
    canRead: false,
    canWrite: false,
    missing: [...META_ADS_PERMISSIONS],
    error: null,
  };
  if (!conn) return empty;

  const expiresAt = conn.token_expires_at;
  const daysLeft = expiresAt ? Math.floor((Date.parse(expiresAt) - Date.now()) / 86_400_000) : null;
  const expired = daysLeft != null && Date.parse(expiresAt!) < Date.now();
  const base = { ...empty, connected: true, connectionId: conn.id, expiresAt, daysLeft, expired };
  if (expired) return { ...base, error: "La conexión venció." };

  const key = `meta-health:${conn.id}`;
  if (opts.fresh) invalidate(key);
  try {
    const granted = await cached(
      key,
      async () => {
        const perms = await metaGet<{ data: { permission: string; status: string }[] }>("me/permissions", decrypt(conn.access_token));
        return perms.data.filter((p) => p.status === "granted").map((p) => p.permission);
      },
      10 * 60_000
    );
    const missing = META_ADS_PERMISSIONS.filter((p) => !granted.includes(p));
    return { ...base, canRead: granted.includes("ads_read") || granted.includes("ads_management"), canWrite: granted.includes("ads_management"), missing };
  } catch (err) {
    const expiredNow = err instanceof MetaApiError && err.code === 190;
    return { ...base, expired: expiredNow || base.expired, error: expiredNow ? "La conexión venció o se revocó." : "No se pudo verificar la conexión con Meta." };
  }
}

export async function markAccountStatus(id: string, error: string | null): Promise<void> {
  await query("update ad_accounts set status = $2, last_error = $3, last_checked_at = now() where id = $1", [
    id,
    error ? "error" : "ok",
    error,
  ]);
}

/** Ids de campañas (externas) creadas desde el panel para el cliente. El piloto automático solo toca estas. */
export async function panelCampaignExternalIds(clientId: string): Promise<Set<string>> {
  const rows = await query<{ id: string | null }>(
    `select meta_campaign_id as id from ad_campaigns where client_id = $1 and meta_campaign_id is not null
     union select external->>'campaign_id' from ad_campaigns where client_id = $1 and external ? 'campaign_id'`,
    [clientId]
  );
  return new Set(rows.map((r) => r.id).filter((x): x is string => Boolean(x)));
}
