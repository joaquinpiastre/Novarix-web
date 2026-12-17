import "server-only";
import { metaTokenFor, type AdAccountRow } from "@/lib/adplatforms/accounts";
import { metaAds, metaAdSets, metaCampaigns, metaInsights, normalizeMetaRow, reviewReason, fromMinor, type MetaInsightRow } from "@/lib/adplatforms/meta";
import { digits, gaql, googleRejections, microsToAmount, normalizeGoogleMetrics } from "@/lib/adplatforms/google";
import { emptyMetrics, sumMetrics, withRatios, type NormalizedMetrics } from "@/lib/adplatforms/types";
import { emptyWindows, type AdEntity, type BudgetHolder, type SearchTerm, type Windows } from "./rules";

// Lee en vivo de Meta o Google todo lo que necesita el optimizador para una
// cuenta: anuncios activos y presupuestos con sus métricas de 3, 7 y 14 días,
// la serie diaria de la cuenta (para detectar gasto anormal y caídas), los
// anuncios rechazados y, en Google, los términos de búsqueda.

export interface AccountSnapshot {
  account: AdAccountRow;
  currency: string;
  ads: AdEntity[];
  budgets: BudgetHolder[];
  searchTerms: SearchTerm[];
  /** Totales de la cuenta por ventana. */
  totals: Windows;
  /** Gasto por día de los últimos 8 días (sin hoy). */
  daily: { date: string; spend: number; results: number }[];
  monthSpend: number;
  rejections: { id: string; name: string; campaignName: string; reason: string }[];
}

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Fechas en Argentina (UTC-3). Las ventanas terminan ayer: días completos. */
export function windowRanges(now = new Date()) {
  const today = new Date(now.getTime() - 3 * 3600_000);
  const y = new Date(today.getTime() - DAY);
  const back = (n: number) => iso(new Date(y.getTime() - (n - 1) * DAY));
  return {
    to: iso(y),
    d3: back(3),
    d7: back(7),
    d14: back(14),
    d8: back(8),
    monthStart: `${iso(today).slice(0, 7)}-01`,
    today: iso(today),
  };
}

type Keyed<T> = Map<string, T>;
function addTo(map: Keyed<NormalizedMetrics[]>, key: string, m: NormalizedMetrics) {
  const list = map.get(key);
  if (list) list.push(m);
  else map.set(key, [m]);
}

function windowsFrom(by: { d3: Keyed<NormalizedMetrics>; d7: Keyed<NormalizedMetrics>; d14: Keyed<NormalizedMetrics> }, key: string): Windows {
  const e = emptyWindows();
  return { d3: by.d3.get(key) ?? e.d3, d7: by.d7.get(key) ?? e.d7, d14: by.d14.get(key) ?? e.d14 };
}

// ---------------------------------------------------------------------------
// Meta

async function collectMeta(acc: AdAccountRow): Promise<AccountSnapshot> {
  const token = await metaTokenFor(acc);
  const r = windowRanges();
  const currency = acc.currency ?? "ARS";
  const [campaigns, adsets, ads, i3, i7, i14, daily, month] = await Promise.all([
    metaCampaigns(acc.external_id, token),
    metaAdSets(acc.external_id, token),
    metaAds(acc.external_id, token),
    metaInsights(acc.external_id, token, "ad", r.d3, r.to),
    metaInsights(acc.external_id, token, "ad", r.d7, r.to),
    metaInsights(acc.external_id, token, "ad", r.d14, r.to),
    metaInsights(acc.external_id, token, "account", r.d8, r.to, { daily: true }),
    metaInsights(acc.external_id, token, "account", r.monthStart, r.today),
  ]);

  const campaignById = new Map(campaigns.map((c) => [c.id, c]));
  const adsetById = new Map(adsets.map((s) => [s.id, s]));
  const isOn = (s?: string) => s === "ACTIVE";

  // Métricas por anuncio y sumadas por conjunto/campaña (lo sumable: gasto, clics, resultados).
  const byAd = { d3: new Map<string, NormalizedMetrics>(), d7: new Map<string, NormalizedMetrics>(), d14: new Map<string, NormalizedMetrics>() };
  const lists = { adset: { d3: new Map(), d7: new Map(), d14: new Map() } as Record<"d3" | "d7" | "d14", Keyed<NormalizedMetrics[]>>, campaign: { d3: new Map(), d7: new Map(), d14: new Map() } as Record<"d3" | "d7" | "d14", Keyed<NormalizedMetrics[]>> };
  const fill = (rows: MetaInsightRow[], w: "d3" | "d7" | "d14") => {
    for (const row of rows) {
      if (!row.ad_id) continue;
      const m = normalizeMetaRow(row);
      byAd[w].set(row.ad_id, m);
      if (row.adset_id) addTo(lists.adset[w], row.adset_id, m);
      if (row.campaign_id) addTo(lists.campaign[w], row.campaign_id, m);
    }
  };
  fill(i3, "d3");
  fill(i7, "d7");
  fill(i14, "d14");
  const summed = (level: "adset" | "campaign") => ({
    d3: new Map([...lists[level].d3].map(([k, v]) => [k, sumMetrics(v)])),
    d7: new Map([...lists[level].d7].map(([k, v]) => [k, sumMetrics(v)])),
    d14: new Map([...lists[level].d14].map(([k, v]) => [k, sumMetrics(v)])),
  });
  const byAdset = summed("adset");
  const byCampaign = summed("campaign");

  const activeAds = ads.filter((a) => isOn(a.effective_status) && isOn(campaignById.get(a.campaign_id)?.effective_status) && isOn(adsetById.get(a.adset_id)?.effective_status));
  const adEntities: AdEntity[] = activeAds.map((a) => ({
    platform: "meta",
    accountId: acc.id,
    id: a.id,
    name: a.name,
    campaignId: a.campaign_id,
    campaignName: campaignById.get(a.campaign_id)?.name ?? "",
    groupId: a.adset_id,
    m: windowsFrom(byAd, a.id),
  }));

  // Presupuestos: el de la campaña (CBO) o el de cada conjunto.
  const budgets: BudgetHolder[] = [];
  for (const c of campaigns) {
    if (!isOn(c.effective_status)) continue;
    const daily = fromMinor(c.daily_budget, currency);
    if (daily) {
      budgets.push({ platform: "meta", accountId: acc.id, level: "meta_campaign", id: c.id, name: c.name, campaignId: c.id, campaignName: c.name, dailyBudget: daily, m: windowsFrom(byCampaign, c.id) });
      continue;
    }
    for (const s of adsets) {
      if (s.campaign_id !== c.id || !isOn(s.effective_status)) continue;
      const sd = fromMinor(s.daily_budget, currency);
      if (sd) budgets.push({ platform: "meta", accountId: acc.id, level: "meta_adset", id: s.id, name: s.name, campaignId: c.id, campaignName: c.name, dailyBudget: sd, m: windowsFrom(byAdset, s.id) });
    }
  }

  const totals: Windows = {
    d3: sumMetrics([...byAd.d3.values()]),
    d7: sumMetrics([...byAd.d7.values()]),
    d14: sumMetrics([...byAd.d14.values()]),
  };
  return {
    account: acc,
    currency,
    ads: adEntities,
    budgets,
    searchTerms: [],
    totals,
    daily: daily.map((d) => {
      const m = normalizeMetaRow(d);
      return { date: d.date_start ?? "", spend: m.spend, results: m.conversions + (m.messages ?? 0) };
    }),
    monthSpend: normalizeMetaRow(month[0]).spend,
    rejections: ads
      .filter((a) => a.effective_status === "DISAPPROVED" || a.effective_status === "WITH_ISSUES")
      .map((a) => ({ id: a.id, name: a.name, campaignName: campaignById.get(a.campaign_id)?.name ?? "", reason: reviewReason(a) })),
  };
}

// ---------------------------------------------------------------------------
// Google

const GM = "metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value";

async function collectGoogle(acc: AdAccountRow): Promise<AccountSnapshot> {
  const r = windowRanges();
  const cid = acc.external_id;
  const adQuery = (from: string) =>
    gaql(
      cid,
      `SELECT ad_group_ad.resource_name, ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group.id, ad_group.name, campaign.id, campaign.name, ${GM}
       FROM ad_group_ad
       WHERE segments.date BETWEEN '${from}' AND '${r.to}'
         AND ad_group_ad.status = 'ENABLED' AND ad_group.status = 'ENABLED' AND campaign.status = 'ENABLED'`
    );
  const campQuery = (from: string, to = r.to) =>
    gaql(cid, `SELECT campaign.id, ${GM} FROM campaign WHERE segments.date BETWEEN '${from}' AND '${to}' AND campaign.status != 'REMOVED'`);

  const [activeAds, a3, a7, a14, campaigns, c3, c7, c14, daily, month, terms, rejections] = await Promise.all([
    gaql(
      cid,
      `SELECT ad_group_ad.resource_name, ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group.id, ad_group.name, campaign.id, campaign.name
       FROM ad_group_ad WHERE ad_group_ad.status = 'ENABLED' AND ad_group.status = 'ENABLED' AND campaign.status = 'ENABLED'`
    ),
    adQuery(r.d3),
    adQuery(r.d7),
    adQuery(r.d14),
    gaql(cid, "SELECT campaign.id, campaign.name, campaign_budget.resource_name, campaign_budget.amount_micros FROM campaign WHERE campaign.status = 'ENABLED'"),
    campQuery(r.d3),
    campQuery(r.d7),
    campQuery(r.d14),
    gaql(cid, `SELECT segments.date, ${GM} FROM customer WHERE segments.date BETWEEN '${r.d8}' AND '${r.to}'`),
    gaql(cid, `SELECT ${GM} FROM customer WHERE segments.date BETWEEN '${r.monthStart}' AND '${r.today}'`),
    gaql(
      cid,
      `SELECT search_term_view.search_term, campaign.id, campaign.name, ${GM}
       FROM search_term_view
       WHERE segments.date BETWEEN '${r.d14}' AND '${r.to}' AND campaign.status = 'ENABLED' AND metrics.clicks > 0`
    ),
    googleRejections(cid),
  ]);

  const sumBy = (rows: typeof a3, keyOf: (row: (typeof a3)[number]) => string) => {
    const lists = new Map<string, NormalizedMetrics[]>();
    for (const row of rows) addTo(lists, keyOf(row), normalizeGoogleMetrics(row.metrics));
    return new Map([...lists].map(([k, v]) => [k, sumMetrics(v)]));
  };
  const adKey = (row: (typeof a3)[number]) => String(row.adGroupAd?.resourceName ?? "");
  const byAd = { d3: sumBy(a3, adKey), d7: sumBy(a7, adKey), d14: sumBy(a14, adKey) };
  const campKey = (row: (typeof a3)[number]) => String(row.campaign?.id ?? "");
  const byCampaign = { d3: sumBy(c3, campKey), d7: sumBy(c7, campKey), d14: sumBy(c14, campKey) };

  const ads: AdEntity[] = activeAds.map((row) => {
    const resource = adKey(row);
    const ad = row.adGroupAd as { ad?: { id?: string; name?: string } } | undefined;
    const groupName = String(row.adGroup?.name ?? "");
    return {
      platform: "google",
      accountId: acc.id,
      id: resource,
      name: ad?.ad?.name || `${groupName} · anuncio ${ad?.ad?.id ?? ""}`.trim(),
      campaignId: String(row.campaign?.id ?? ""),
      campaignName: String(row.campaign?.name ?? ""),
      groupId: String(row.adGroup?.id ?? ""),
      m: windowsFrom(byAd, resource),
    };
  });

  const budgets: BudgetHolder[] = campaigns
    .filter((row) => row.campaignBudget?.resourceName && row.campaignBudget?.amountMicros != null)
    .map((row) => {
      const id = String(row.campaign?.id ?? "");
      return {
        platform: "google",
        accountId: acc.id,
        level: "google_budget",
        id: String(row.campaignBudget!.resourceName),
        name: String(row.campaign?.name ?? id),
        campaignId: id,
        campaignName: String(row.campaign?.name ?? id),
        dailyBudget: microsToAmount(row.campaignBudget!.amountMicros),
        m: windowsFrom(byCampaign, id),
      };
    });

  // Términos de búsqueda agregados por campaña (vienen por grupo y día).
  const termMap = new Map<string, SearchTerm>();
  for (const row of terms) {
    const term = String((row.searchTermView as { searchTerm?: string } | undefined)?.searchTerm ?? "").trim();
    if (!term) continue;
    const campaignId = String(row.campaign?.id ?? "");
    const k = `${campaignId}:${term.toLowerCase()}`;
    const m = normalizeGoogleMetrics(row.metrics);
    const prev = termMap.get(k);
    if (prev) {
      prev.cost += m.spend;
      prev.clicks += m.clicks;
      prev.conversions += m.conversions;
    } else {
      termMap.set(k, { accountId: acc.id, campaignId, campaignName: String(row.campaign?.name ?? ""), term, cost: m.spend, clicks: m.clicks, conversions: m.conversions });
    }
  }

  const dailyMap = new Map<string, NormalizedMetrics[]>();
  for (const row of daily) addTo(dailyMap, String(row.segments?.date ?? ""), normalizeGoogleMetrics(row.metrics));
  const totalsOf = (map: Map<string, NormalizedMetrics>) => sumMetrics([...map.values()]);

  return {
    account: acc,
    currency: acc.currency ?? "ARS",
    ads,
    budgets,
    searchTerms: [...termMap.values()].map((t) => ({ ...t, cost: Math.round(t.cost * 100) / 100 })),
    totals: { d3: totalsOf(byCampaign.d3), d7: totalsOf(byCampaign.d7), d14: totalsOf(byCampaign.d14) },
    daily: [...dailyMap].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => {
      const m = sumMetrics(list);
      return { date, spend: m.spend, results: m.conversions };
    }),
    monthSpend: month.reduce((s, row) => s + normalizeGoogleMetrics(row.metrics).spend, 0),
    rejections: rejections.map((x) => ({ id: x.adResource, name: x.adName, campaignName: x.campaignName, reason: x.reason })),
  };
}

export async function collectAccount(acc: AdAccountRow): Promise<AccountSnapshot> {
  return acc.platform === "meta" ? collectMeta(acc) : collectGoogle(acc);
}

/** Totales vacíos (por si una cuenta no tiene datos). */
export function zeroMetrics(): NormalizedMetrics {
  return withRatios(emptyMetrics());
}

export { digits };
