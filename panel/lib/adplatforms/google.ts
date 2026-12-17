import "server-only";
import { withRetry } from "./retry";
import { emptyMetrics, withRatios, type CampaignMetricsRow, type NormalizedMetrics } from "./types";

// Google Ads API por REST (sin librería). Versión verificada en la
// documentación oficial el 2026-12-17: la más nueva es v26 (v26.3, del
// 09/12/2026; vence en noviembre de 2027). Override por env
// (GOOGLE_ADS_API_VERSION) para cambiar sin tocar código.
// https://developers.google.com/google-ads/api/docs/sunset-dates
//
// Todo pasa por la cuenta administradora (MCC) de Novarix:
// login-customer-id = GOOGLE_ADS_LOGIN_CUSTOMER_ID. El token de acceso sale del
// refresh token (GOOGLE_ADS_REFRESH_TOKEN) de un usuario con acceso a la MCC.

const VERSION = () => process.env.GOOGLE_ADS_API_VERSION?.trim() || "v26";
const BASE = () => `https://googleads.googleapis.com/${VERSION()}`;

function env(name: string): string | null {
  return process.env[name]?.trim() || null;
}

export function digits(id: string): string {
  return id.replace(/\D/g, "");
}

export function isGoogleAdsConfigured(): boolean {
  return Boolean(env("GOOGLE_ADS_CLIENT_ID") && env("GOOGLE_ADS_CLIENT_SECRET") && env("GOOGLE_ADS_REFRESH_TOKEN") && env("GOOGLE_ADS_LOGIN_CUSTOMER_ID"));
}

export function loginCustomerId(): string {
  const id = env("GOOGLE_ADS_LOGIN_CUSTOMER_ID");
  if (!id) throw new GoogleAdsError("Falta GOOGLE_ADS_LOGIN_CUSTOMER_ID (cuenta administradora de Novarix).", 0, "CONFIG");
  return digits(id);
}

export class GoogleAdsError extends Error {
  constructor(
    message: string,
    public httpStatus: number,
    public status: string | null,
    /** Mensajes de cada error de la API (GoogleAdsFailure), para mostrar. */
    public details: string[] = []
  ) {
    super(message);
    this.name = "GoogleAdsError";
  }
}

export function isGoogleTransient(err: unknown): boolean {
  if (!(err instanceof GoogleAdsError)) return false;
  return err.httpStatus === 429 || err.httpStatus === 503 || err.status === "RESOURCE_EXHAUSTED" || err.status === "UNAVAILABLE";
}

export function googleErrorText(err: unknown): string {
  if (err instanceof GoogleAdsError) {
    if (err.status === "CONFIG") return err.message;
    if (err.httpStatus === 401 || err.status === "UNAUTHENTICATED") return "Google rechazó las credenciales. Revisá GOOGLE_ADS_REFRESH_TOKEN, CLIENT_ID y CLIENT_SECRET.";
    if (err.httpStatus === 403 || err.status === "PERMISSION_DENIED") {
      return `Google no dio permiso${err.details.length ? `: ${err.details.join(" · ")}` : "."} Revisá que la cuenta esté vinculada a la MCC de Novarix y el nivel de acceso de la API.`;
    }
    if (isGoogleTransient(err)) return "Google está limitando los pedidos por ahora. Probá de nuevo en unos minutos.";
    return `Google: ${err.details.length ? err.details.join(" · ") : err.message}`;
  }
  return err instanceof Error ? err.message : String(err);
}

// ---------------------------------------------------------------------------
// Autenticación

declare global {
  // eslint-disable-next-line no-var
  var __googleAdsToken: { token: string; expires: number } | undefined;
}

async function accessToken(): Promise<string> {
  const cachedToken = global.__googleAdsToken;
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.token;
  const clientId = env("GOOGLE_ADS_CLIENT_ID");
  const clientSecret = env("GOOGLE_ADS_CLIENT_SECRET");
  const refreshToken = env("GOOGLE_ADS_REFRESH_TOKEN");
  if (!clientId || !clientSecret || !refreshToken) {
    throw new GoogleAdsError("Google Ads no está configurado en el servidor (faltan las variables GOOGLE_ADS_*).", 0, "CONFIG");
  }
  const res = await fetch("https://www.googleapis.com/oauth2/v3/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!res.ok || !json.access_token) {
    // Nunca se loguea ni se muestra el token: solo el tipo de error.
    throw new GoogleAdsError(`No se pudo obtener el acceso a Google (${json.error ?? res.status}).`, 401, "UNAUTHENTICATED");
  }
  global.__googleAdsToken = { token: json.access_token, expires: Date.now() + (json.expires_in ?? 3600) * 1000 };
  return json.access_token;
}

async function headers(): Promise<Record<string, string>> {
  const h: Record<string, string> = {
    authorization: `Bearer ${await accessToken()}`,
    "content-type": "application/json",
    "login-customer-id": loginCustomerId(),
  };
  // El developer token se manda si está configurado (Google pasó el acceso a
  // nivel de proyecto de Google Cloud; las cuentas viejas lo siguen usando).
  const dev = env("GOOGLE_ADS_DEVELOPER_TOKEN");
  if (dev) h["developer-token"] = dev;
  return h;
}

interface GoogleErrorBody {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: { errors?: { message?: string; errorCode?: Record<string, string>; trigger?: { stringValue?: string } }[] }[];
  };
}

async function call<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE()}/${path}`, { method: "POST", headers: await headers(), body: JSON.stringify(body), cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as T & GoogleErrorBody;
  if (!res.ok || (json as GoogleErrorBody).error) {
    const e = (json as GoogleErrorBody).error ?? {};
    if (res.status === 401) global.__googleAdsToken = undefined;
    const details = (e.details ?? [])
      .flatMap((d) => d.errors ?? [])
      .map((x) => [x.message, x.trigger?.stringValue ? `("${x.trigger.stringValue}")` : null].filter(Boolean).join(" "))
      .filter(Boolean)
      .slice(0, 5);
    throw new GoogleAdsError(e.message ?? `Error de Google Ads (HTTP ${res.status})`, res.status, e.status ?? null, details);
  }
  return json;
}

// ---------------------------------------------------------------------------
// GAQL

/** Resultado de una fila de GAQL (camelCase; los int64 vienen como string). */
export type GaqlRow = Record<string, Record<string, unknown> | undefined>;

export async function gaql(customerId: string, queryText: string, maxPages = 10): Promise<GaqlRow[]> {
  const rows: GaqlRow[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const res = await withRetry(
      () => call<{ results?: GaqlRow[]; nextPageToken?: string }>(`customers/${digits(customerId)}/googleAds:search`, { query: queryText, ...(pageToken ? { pageToken } : {}) }),
      { isTransient: isGoogleTransient }
    );
    rows.push(...(res.results ?? []));
    pageToken = res.nextPageToken;
    if (!pageToken) break;
  }
  return rows;
}

/** Varias operaciones juntas: o se aplican todas o ninguna. */
export async function googleMutate(customerId: string, mutateOperations: Record<string, unknown>[]): Promise<{ mutateOperationResponses?: Record<string, { resourceName?: string }>[] }> {
  return withRetry(() => call(`customers/${digits(customerId)}/googleAds:mutate`, { mutateOperations }), { isTransient: isGoogleTransient });
}

const n = (v: unknown): number => (v == null || v === "" ? 0 : Number(v));
export const microsToAmount = (v: unknown): number => Math.round((n(v) / 1_000_000) * 100) / 100;
export const amountToMicros = (v: number): string => String(Math.round(v * 100) * 10_000);

export function normalizeGoogleMetrics(m: Record<string, unknown> | undefined): NormalizedMetrics {
  return withRatios({
    ...emptyMetrics(),
    spend: microsToAmount(m?.costMicros),
    impressions: n(m?.impressions),
    clicks: n(m?.clicks),
    conversions: Math.round(n(m?.conversions) * 100) / 100,
    conversionValue: Math.round(n(m?.conversionsValue) * 100) / 100,
  });
}

const METRIC_FIELDS = "metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value";
const dateFilter = (from: string, to: string) => `segments.date BETWEEN '${from}' AND '${to}'`;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function assertDates(...d: string[]) {
  for (const x of d) if (!ISO.test(x)) throw new Error("Fecha inválida.");
}

export async function googleAccountTotals(customerId: string, from: string, to: string): Promise<NormalizedMetrics> {
  assertDates(from, to);
  const rows = await gaql(customerId, `SELECT ${METRIC_FIELDS} FROM customer WHERE ${dateFilter(from, to)}`);
  // Por las dudas (si vinieran varias filas), se suman.
  const total = rows.reduce(
    (acc, r) => {
      const m = normalizeGoogleMetrics(r.metrics);
      acc.spend += m.spend;
      acc.impressions += m.impressions;
      acc.clicks += m.clicks;
      acc.conversions += m.conversions;
      acc.conversionValue += m.conversionValue;
      return acc;
    },
    emptyMetrics()
  );
  return withRatios(total);
}

export async function googleCampaignRows(accountId: string, customerId: string, from: string, to: string): Promise<CampaignMetricsRow[]> {
  assertDates(from, to);
  const [all, withMetrics] = await Promise.all([
    gaql(customerId, "SELECT campaign.id, campaign.name, campaign.status, campaign_budget.amount_micros FROM campaign WHERE campaign.status != 'REMOVED'"),
    gaql(customerId, `SELECT campaign.id, ${METRIC_FIELDS} FROM campaign WHERE ${dateFilter(from, to)} AND campaign.status != 'REMOVED'`),
  ]);
  const metricsById = new Map<string, NormalizedMetrics>();
  for (const r of withMetrics) {
    const id = String(r.campaign?.id ?? "");
    const prev = metricsById.get(id);
    const m = normalizeGoogleMetrics(r.metrics);
    metricsById.set(
      id,
      prev
        ? withRatios({ ...prev, spend: prev.spend + m.spend, impressions: prev.impressions + m.impressions, clicks: prev.clicks + m.clicks, conversions: prev.conversions + m.conversions, conversionValue: prev.conversionValue + m.conversionValue })
        : m
    );
  }
  return all
    .map((r) => {
      const id = String(r.campaign?.id ?? "");
      return {
        platform: "google" as const,
        accountId,
        externalId: id,
        name: String(r.campaign?.name ?? id),
        status: String(r.campaign?.status ?? ""),
        effectiveStatus: null,
        dailyBudget: r.campaignBudget?.amountMicros != null ? microsToAmount(r.campaignBudget.amountMicros) : null,
        metrics: metricsById.get(id) ?? withRatios(emptyMetrics()),
      };
    })
    .sort((a, b) => b.metrics.spend - a.metrics.spend || a.name.localeCompare(b.name));
}

export interface GoogleRejection {
  adResource: string;
  adName: string;
  campaignName: string;
  reason: string;
}

export async function googleRejections(customerId: string): Promise<GoogleRejection[]> {
  const rows = await gaql(
    customerId,
    `SELECT ad_group_ad.resource_name, ad_group_ad.ad.id, ad_group_ad.ad.name, campaign.name,
            ad_group_ad.policy_summary.approval_status, ad_group_ad.policy_summary.policy_topic_entries
     FROM ad_group_ad
     WHERE ad_group_ad.policy_summary.approval_status = 'DISAPPROVED' AND ad_group_ad.status != 'REMOVED'`
  );
  return rows.map((r) => {
    const aga = r.adGroupAd as { resourceName?: string; ad?: { id?: string; name?: string }; policySummary?: { policyTopicEntries?: { topic?: string; type?: string }[] } } | undefined;
    const topics = (aga?.policySummary?.policyTopicEntries ?? []).map((t) => t.topic).filter(Boolean);
    return {
      adResource: aga?.resourceName ?? "",
      adName: aga?.ad?.name || `Anuncio ${aga?.ad?.id ?? ""}`.trim(),
      campaignName: String(r.campaign?.name ?? ""),
      reason: topics.length ? `Políticas de Google: ${topics.join(", ")}` : "Google lo rechazó (sin detalle del motivo).",
    };
  });
}

export async function googleCustomerInfo(customerId: string): Promise<{ id: string; name: string; currency: string; timezone: string | null }> {
  const rows = await gaql(customerId, "SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone FROM customer LIMIT 1");
  const c = rows[0]?.customer as { id?: string; descriptiveName?: string; currencyCode?: string; timeZone?: string } | undefined;
  if (!c) throw new GoogleAdsError("No se encontró la cuenta en Google Ads.", 404, "NOT_FOUND");
  return { id: digits(String(c.id ?? customerId)), name: c.descriptiveName || digits(customerId), currency: (c.currencyCode ?? "ARS").toUpperCase(), timezone: c.timeZone ?? null };
}

export async function googleListClientAccounts(): Promise<{ id: string; name: string; currency: string; timezone: string | null }[]> {
  const rows = await gaql(
    loginCustomerId(),
    `SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code, customer_client.time_zone,
            customer_client.manager, customer_client.status
     FROM customer_client WHERE customer_client.manager = false AND customer_client.status = 'ENABLED'`
  );
  return rows.map((r) => {
    const c = r.customerClient as { id?: string; descriptiveName?: string; currencyCode?: string; timeZone?: string };
    return { id: digits(String(c.id ?? "")), name: c.descriptiveName || String(c.id), currency: (c.currencyCode ?? "ARS").toUpperCase(), timezone: c.timeZone ?? null };
  });
}

// ---------------------------------------------------------------------------
// Escrituras puntuales

export const campaignResource = (customerId: string, campaignId: string) => `customers/${digits(customerId)}/campaigns/${digits(campaignId)}`;

export async function googleSetCampaignStatus(customerId: string, campaignId: string, status: "ENABLED" | "PAUSED"): Promise<void> {
  await googleMutate(customerId, [{ campaignOperation: { update: { resourceName: campaignResource(customerId, campaignId), status }, updateMask: "status" } }]);
}

export async function googleSetAdStatus(customerId: string, adGroupAdResource: string, status: "ENABLED" | "PAUSED"): Promise<void> {
  await googleMutate(customerId, [{ adGroupAdOperation: { update: { resourceName: adGroupAdResource, status }, updateMask: "status" } }]);
}

export async function googleSetBudget(customerId: string, budgetResource: string, amount: number): Promise<void> {
  await googleMutate(customerId, [{ campaignBudgetOperation: { update: { resourceName: budgetResource, amountMicros: amountToMicros(amount) }, updateMask: "amountMicros" } }]);
}

export async function googleAddNegative(customerId: string, campaignId: string, text: string): Promise<void> {
  await googleMutate(customerId, [
    { campaignCriterionOperation: { create: { campaign: campaignResource(customerId, campaignId), negative: true, keyword: { text, matchType: "EXACT" } } } },
  ]);
}

export async function googleCampaignBudget(customerId: string, campaignId: string): Promise<{ resource: string; amount: number; status: string } | null> {
  const rows = await gaql(
    customerId,
    `SELECT campaign.status, campaign_budget.resource_name, campaign_budget.amount_micros FROM campaign WHERE campaign.id = ${digits(campaignId)}`
  );
  const r = rows[0];
  if (!r?.campaignBudget?.resourceName) return null;
  return { resource: String(r.campaignBudget.resourceName), amount: microsToAmount(r.campaignBudget.amountMicros), status: String(r.campaign?.status ?? "") };
}
