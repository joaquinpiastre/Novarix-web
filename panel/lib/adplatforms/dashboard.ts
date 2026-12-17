import "server-only";
import { log } from "@/lib/log";
import { MetaApiError } from "@/lib/meta/client";
import { cached, invalidate } from "./cache";
import { listClientAdAccounts, markAccountStatus, metaTokenFor, type AdAccountRow } from "./accounts";
import { metaAds, metaCampaignRows, metaCampaigns, metaErrorText, metaInsights, normalizeMetaRow, reviewReason } from "./meta";
import { GoogleAdsError, googleAccountTotals, googleCampaignRows, googleErrorText, googleRejections } from "./google";
import { previousRange, type AdsDashboard, type PlatformBlock } from "./types";

// Tablero de pauta en vivo: por cada cuenta vinculada, los totales del
// período y del anterior, cada campaña y los anuncios rechazados. Nada se
// guarda en la base; queda en el caché de memoria 10 minutos.

/** Mensaje en castellano para mostrar, sin tokens ni detalles internos. */
export function platformErrorText(err: unknown): string {
  if (err instanceof MetaApiError) return metaErrorText(err);
  if (err instanceof GoogleAdsError) return googleErrorText(err);
  return err instanceof Error ? err.message : String(err);
}

async function metaBlock(acc: AdAccountRow, from: string, to: string, prevFrom: string, prevTo: string): Promise<PlatformBlock> {
  const token = await metaTokenFor(acc);
  const currency = acc.currency ?? "ARS";
  const [cur, prev, campaignInsights, campaigns, ads] = await Promise.all([
    metaInsights(acc.external_id, token, "account", from, to),
    metaInsights(acc.external_id, token, "account", prevFrom, prevTo),
    metaInsights(acc.external_id, token, "campaign", from, to),
    metaCampaigns(acc.external_id, token),
    metaAds(acc.external_id, token),
  ]);
  const campaignNames = new Map(campaigns.map((c) => [c.id, c.name]));
  return {
    platform: "meta",
    accountId: acc.id,
    accountExternalId: acc.external_id,
    accountName: acc.name ?? acc.external_id,
    currency,
    current: normalizeMetaRow(cur[0]),
    previous: normalizeMetaRow(prev[0]),
    campaigns: metaCampaignRows(acc.id, currency, campaigns, campaignInsights),
    rejections: ads
      .filter((a) => a.effective_status === "DISAPPROVED" || a.effective_status === "WITH_ISSUES")
      .map((a) => ({ adId: a.id, adName: a.name, campaignName: campaignNames.get(a.campaign_id) ?? "", reason: reviewReason(a) })),
  };
}

async function googleBlock(acc: AdAccountRow, from: string, to: string, prevFrom: string, prevTo: string): Promise<PlatformBlock> {
  const [cur, prev, campaigns, rejections] = await Promise.all([
    googleAccountTotals(acc.external_id, from, to),
    googleAccountTotals(acc.external_id, prevFrom, prevTo),
    googleCampaignRows(acc.id, acc.external_id, from, to),
    googleRejections(acc.external_id),
  ]);
  return {
    platform: "google",
    accountId: acc.id,
    accountExternalId: acc.external_id,
    accountName: acc.name ?? acc.external_id,
    currency: acc.currency ?? "ARS",
    current: cur,
    previous: prev,
    campaigns,
    rejections: rejections.map((r) => ({ adId: r.adResource, adName: r.adName, campaignName: r.campaignName, reason: r.reason })),
  };
}

export async function accountBlock(acc: AdAccountRow, from: string, to: string, opts: { fresh?: boolean } = {}): Promise<PlatformBlock> {
  const { prevFrom, prevTo } = previousRange(from, to);
  const key = `ads:${acc.id}:block:${from}:${to}`;
  const run = () => (acc.platform === "meta" ? metaBlock(acc, from, to, prevFrom, prevTo) : googleBlock(acc, from, to, prevFrom, prevTo));
  if (opts.fresh) invalidate(key);
  return cached(key, run);
}

export async function getClientAdsDashboard(clientId: string, from: string, to: string, opts: { fresh?: boolean } = {}): Promise<AdsDashboard> {
  const accounts = await listClientAdAccounts(clientId);
  const { prevFrom, prevTo } = previousRange(from, to);
  const results = await Promise.allSettled(accounts.map((a) => accountBlock(a, from, to, opts)));
  const dash: AdsDashboard = { from, to, prevFrom, prevTo, blocks: [], errors: [], fetchedAt: new Date().toISOString() };
  for (const [i, r] of results.entries()) {
    const acc = accounts[i]!;
    if (r.status === "fulfilled") {
      dash.blocks.push(r.value);
      if (acc.status === "error") await markAccountStatus(acc.id, null);
    } else {
      const message = platformErrorText(r.reason);
      log.warn("ads dashboard: account failed", { accountId: acc.id, platform: acc.platform, err: message });
      dash.errors.push({ accountId: acc.id, platform: acc.platform, accountName: acc.name ?? acc.external_id, message });
      await markAccountStatus(acc.id, message);
    }
  }
  return dash;
}
