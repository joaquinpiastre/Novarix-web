import "server-only";
import { metaGet, metaGetAllPages, MetaApiError } from "@/lib/meta/client";
import { metaPost, MetaWriteError, metaErrorText } from "@/lib/ads/graph";
import { currencyOffset, toMinorUnits } from "@/lib/ads/money";
import { withRetry } from "./retry";
import { emptyMetrics, withRatios, type CampaignMetricsRow, type NormalizedMetrics } from "./types";

// Meta Marketing API (Graph API, versión en lib/meta/client.ts): lecturas en
// vivo normalizadas y escrituras puntuales (estado y presupuesto).

/** Límite de pedidos de Meta (el pedido no se procesó: se puede reintentar sin duplicar). */
export function isMetaThrottle(err: unknown): boolean {
  if (!(err instanceof MetaApiError)) return false;
  return [4, 17, 32, 613, 80000, 80003, 80004, 80014].includes(err.code ?? -1);
}

/** Pasajero en lecturas: límites + errores momentáneos del servicio. */
export function isMetaTransientRead(err: unknown): boolean {
  if (!(err instanceof MetaApiError)) return false;
  return isMetaThrottle(err) || err.code === 1 || err.code === 2;
}

export async function metaRead<T>(path: string, token: string, params: Record<string, string> = {}): Promise<T> {
  return withRetry(() => metaGet<T>(path, token, params), { isTransient: isMetaTransientRead });
}

export async function metaReadAll<T>(path: string, token: string, params: Record<string, string> = {}, maxPages = 20): Promise<T[]> {
  return withRetry(() => metaGetAllPages<T>(path, token, params, maxPages), { isTransient: isMetaTransientRead });
}

/** Escritura: solo se reintenta si Meta la rechazó por límite (no la procesó). */
export async function metaWrite<T = { id?: string; success?: boolean }>(path: string, token: string, params: Record<string, unknown> = {}): Promise<T> {
  return withRetry(() => metaPost<T>(path, token, params), { isTransient: isMetaThrottle });
}

export { metaErrorText, MetaWriteError };

// ---------------------------------------------------------------------------
// Métricas

type ActionList = { action_type: string; value: string }[] | undefined;

export interface MetaInsightRow {
  date_start?: string;
  account_id?: string;
  campaign_id?: string;
  campaign_name?: string;
  adset_id?: string;
  adset_name?: string;
  ad_id?: string;
  ad_name?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  inline_link_clicks?: string;
  frequency?: string;
  actions?: ActionList;
  action_values?: ActionList;
}

export const META_INSIGHT_FIELDS = "spend,impressions,reach,clicks,inline_link_clicks,frequency,actions,action_values";

function firstAction(list: ActionList, types: string[]): number {
  // Meta repite el mismo resultado con varios nombres (ej: "purchase" ya incluye
  // "offsite_conversion.fb_pixel_purchase"): se toma el primero que exista, sin sumar.
  for (const t of types) {
    const hit = list?.find((a) => a.action_type === t);
    if (hit) return Number(hit.value || 0);
  }
  return 0;
}

const PURCHASE_TYPES = ["purchase", "offsite_conversion.fb_pixel_purchase", "onsite_web_purchase", "onsite_conversion.purchase"];
const LEAD_TYPES = ["lead", "offsite_conversion.fb_pixel_lead", "onsite_conversion.lead_grouped"];
const MESSAGE_TYPES = ["onsite_conversion.messaging_conversation_started_7d"];

export function normalizeMetaRow(r: MetaInsightRow | undefined): NormalizedMetrics {
  if (!r) return withRatios({ ...emptyMetrics(), messages: 0 });
  const purchases = firstAction(r.actions, PURCHASE_TYPES);
  const leads = firstAction(r.actions, LEAD_TYPES);
  const m: NormalizedMetrics = {
    ...emptyMetrics(),
    spend: Number(r.spend ?? 0),
    impressions: Number(r.impressions ?? 0),
    reach: r.reach != null ? Number(r.reach) : null,
    clicks: Number(r.inline_link_clicks ?? r.clicks ?? 0),
    conversions: purchases + leads,
    conversionValue: firstAction(r.action_values, PURCHASE_TYPES),
    messages: firstAction(r.actions, MESSAGE_TYPES),
    frequency: r.frequency != null ? Math.round(Number(r.frequency) * 100) / 100 : null,
  };
  return withRatios(m);
}

export async function metaInsights(
  accountExternalId: string,
  token: string,
  level: "account" | "campaign" | "adset" | "ad",
  from: string,
  to: string,
  opts: { daily?: boolean } = {}
): Promise<MetaInsightRow[]> {
  const idFields = { account: "account_id", campaign: "campaign_id,campaign_name", adset: "campaign_id,campaign_name,adset_id,adset_name", ad: "campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name" }[level];
  return metaReadAll<MetaInsightRow>(`act_${accountExternalId}/insights`, token, {
    level,
    fields: `${idFields},${META_INSIGHT_FIELDS}`,
    time_range: JSON.stringify({ since: from, until: to }),
    ...(opts.daily ? { time_increment: "1" } : {}),
    limit: "500",
  });
}

export interface MetaCampaignInfo {
  id: string;
  name: string;
  status: string;
  effective_status?: string;
  objective?: string;
  daily_budget?: string;
  lifetime_budget?: string;
}

export async function metaCampaigns(accountExternalId: string, token: string): Promise<MetaCampaignInfo[]> {
  return metaReadAll<MetaCampaignInfo>(`act_${accountExternalId}/campaigns`, token, {
    fields: "id,name,status,effective_status,objective,daily_budget,lifetime_budget",
    limit: "200",
  });
}

export interface MetaAdSetInfo {
  id: string;
  name: string;
  campaign_id: string;
  status: string;
  effective_status?: string;
  daily_budget?: string;
  lifetime_budget?: string;
}

export async function metaAdSets(accountExternalId: string, token: string): Promise<MetaAdSetInfo[]> {
  return metaReadAll<MetaAdSetInfo>(`act_${accountExternalId}/adsets`, token, {
    fields: "id,name,campaign_id,status,effective_status,daily_budget,lifetime_budget",
    limit: "200",
  });
}

export interface MetaAdInfo {
  id: string;
  name: string;
  adset_id: string;
  campaign_id: string;
  status: string;
  effective_status?: string;
  ad_review_feedback?: { global?: Record<string, string> };
}

export async function metaAds(accountExternalId: string, token: string): Promise<MetaAdInfo[]> {
  return metaReadAll<MetaAdInfo>(`act_${accountExternalId}/ads`, token, {
    fields: "id,name,adset_id,campaign_id,status,effective_status,ad_review_feedback",
    limit: "200",
  });
}

export function reviewReason(ad: MetaAdInfo): string {
  const g = ad.ad_review_feedback?.global;
  return g ? Object.entries(g).map(([k, v]) => (v ? `${k}: ${v}` : k)).join(" · ") : "Meta no informó el motivo.";
}

/** Presupuesto en minor units de Meta -> moneda. */
export function fromMinor(v: string | undefined, currency: string): number | null {
  if (v == null || v === "" || Number(v) === 0) return null;
  return Number(v) / currencyOffset(currency);
}

export function metaCampaignRows(
  accountId: string,
  currency: string,
  campaigns: MetaCampaignInfo[],
  insights: MetaInsightRow[]
): CampaignMetricsRow[] {
  const byId = new Map(insights.map((r) => [r.campaign_id, r]));
  return campaigns
    .filter((c) => c.status !== "DELETED" && c.status !== "ARCHIVED")
    .map((c) => ({
      platform: "meta" as const,
      accountId,
      externalId: c.id,
      name: c.name,
      status: c.status,
      effectiveStatus: c.effective_status ?? null,
      dailyBudget: fromMinor(c.daily_budget, currency),
      metrics: normalizeMetaRow(byId.get(c.id)),
    }))
    .sort((a, b) => b.metrics.spend - a.metrics.spend || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// Escrituras

export async function metaGetObject<T>(id: string, token: string, fields: string): Promise<T> {
  return metaRead<T>(id, token, { fields });
}

export async function metaSetStatus(id: string, token: string, status: "ACTIVE" | "PAUSED"): Promise<void> {
  await metaWrite(id, token, { status });
}

export async function metaSetDailyBudget(id: string, token: string, amount: number, currency: string): Promise<void> {
  await metaWrite(id, token, { daily_budget: toMinorUnits(amount, currency) });
}

// ---------------------------------------------------------------------------
// Cuentas disponibles para vincular

export interface MetaAvailableAccount {
  id: string;
  name: string;
  currency: string;
  timezone: string | null;
  status: number;
}

export async function metaListAdAccounts(token: string): Promise<MetaAvailableAccount[]> {
  const rows = await metaReadAll<{ account_id: string; name?: string; currency?: string; timezone_name?: string; account_status?: number }>(
    "me/adaccounts",
    token,
    { fields: "account_id,name,currency,timezone_name,account_status", limit: "200" }
  );
  return rows.map((r) => ({
    id: r.account_id,
    name: r.name ?? r.account_id,
    currency: (r.currency ?? "ARS").toUpperCase(),
    timezone: r.timezone_name ?? null,
    status: r.account_status ?? 1,
  }));
}

export interface MetaAvailablePage {
  id: string;
  name: string;
  instagram: { id: string; username: string | null } | null;
}

export async function metaListPages(token: string): Promise<MetaAvailablePage[]> {
  const rows = await metaReadAll<{ id: string; name?: string; instagram_business_account?: { id: string; username?: string } }>("me/accounts", token, {
    fields: "id,name,instagram_business_account{id,username}",
    limit: "200",
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name ?? r.id,
    instagram: r.instagram_business_account ? { id: r.instagram_business_account.id, username: r.instagram_business_account.username ?? null } : null,
  }));
}

export async function metaReadAccount(accountExternalId: string, token: string): Promise<MetaAvailableAccount> {
  const r = await metaRead<{ account_id?: string; name?: string; currency?: string; timezone_name?: string; account_status?: number }>(
    `act_${accountExternalId}`,
    token,
    { fields: "account_id,name,currency,timezone_name,account_status" }
  );
  return {
    id: r.account_id ?? accountExternalId,
    name: r.name ?? accountExternalId,
    currency: (r.currency ?? "ARS").toUpperCase(),
    timezone: r.timezone_name ?? null,
    status: r.account_status ?? 1,
  };
}
