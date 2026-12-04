import "server-only";
import { query, queryOne } from "@/lib/db";
import { decrypt } from "@/lib/crypto/encryption";
import { log } from "@/lib/log";
import { metaGet, MetaApiError } from "@/lib/meta/client";
import { getBoss, ADS_BUILD_JOB } from "@/lib/jobs/queue";
import { metaPost } from "./graph";
import { toMinorUnits } from "./money";
export { toMinorUnits };
import { AD_OBJECTIVE_LABELS, formatMoney, type AdObjective, type CampaignStats, type ProposalOption } from "./schema";

// Ciclo de vida de una campaña armada por la IA, despues de elegirla:
// guardarla, mandarla a crear (job), activarla/pausarla, cambiar
// presupuesto, traer resultados. Cada cambio queda en ad_campaign_events.

export interface AdCampaignRow {
  id: string;
  client_id: string;
  ad_account_asset_id: string | null;
  campaign_id: string | null;
  name: string;
  objective: AdObjective;
  status: "creating" | "review" | "active" | "paused" | "ended" | "failed";
  spec: ProposalOption;
  currency: string;
  daily_budget: number;
  end_date: string | null;
  total_budget: number | null;
  autopilot: boolean;
  max_daily_budget: number;
  max_change_pct: number;
  meta_campaign_id: string | null;
  meta_adset_id: string | null;
  progress: string | null;
  stats: CampaignStats | null;
  last_budget_change_at: string | null;
  activated_at: string | null;
  created_by: string | null;
}

export interface AdRow {
  id: string;
  ad_campaign_id: string;
  position: number;
  source: "instagram_post" | "facebook_post" | "library_video";
  source_ref: string;
  label: string | null;
  primary_text: string | null;
  headline: string | null;
  meta_video_id: string | null;
  meta_creative_id: string | null;
  meta_ad_id: string | null;
  status: "pending" | "active" | "paused" | "failed";
  stats: CampaignStats | null;
}

const CAMPAIGN_COLUMNS = `id, client_id, ad_account_asset_id, campaign_id, name, objective, status, spec, currency,
  daily_budget::float8 as daily_budget, end_date::text, total_budget::float8 as total_budget, autopilot,
  max_daily_budget::float8 as max_daily_budget, max_change_pct, meta_campaign_id, meta_adset_id, progress, stats,
  last_budget_change_at::text, activated_at::text, created_by`;

export async function getAdCampaign(id: string): Promise<AdCampaignRow | null> {
  return queryOne<AdCampaignRow>(`select ${CAMPAIGN_COLUMNS} from ad_campaigns where id = $1`, [id]);
}

export async function getAds(adCampaignId: string): Promise<AdRow[]> {
  return query<AdRow>("select * from ad_campaign_ads where ad_campaign_id = $1 order by position", [adCampaignId]);
}

export async function logEvent(
  adCampaignId: string,
  kind: string,
  message: string,
  details: Record<string, unknown> | null = null,
  actorId: string | null = null
): Promise<void> {
  await query("insert into ad_campaign_events (ad_campaign_id, kind, message, details, actor_id) values ($1, $2, $3, $4, $5)", [
    adCampaignId,
    kind,
    message,
    details ? JSON.stringify(details) : null,
    actorId,
  ]);
}

/** Token de la conexion de Meta del cliente (descifrado, solo en el server). */
export async function tokenForClient(clientId: string): Promise<string> {
  const conn = await queryOne<{ access_token: string }>(
    "select access_token from meta_connections where client_id = $1 order by created_at desc limit 1",
    [clientId]
  );
  if (!conn) throw new Error("El cliente ya no tiene Facebook conectado.");
  return decrypt(conn.access_token);
}


function addDays(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function createAdCampaign(input: {
  clientId: string;
  proposalId: string;
  adAccountAssetId: string;
  currency: string;
  option: ProposalOption;
  maxDailyBudget: number;
  autopilot: boolean;
  actorId: string;
}): Promise<string> {
  const o = input.option;
  const endDate = addDays(o.duration_days);
  // Fila en la lista de campañas del cliente (pestaña Marketing), enlazada a Meta cuando se cree.
  const legacy = await queryOne<{ id: string }>(
    `insert into campaigns (client_id, name, objective, channel, start_date, end_date, budget, status, created_by)
     values ($1, $2, $3, 'meta', current_date, $4, $5, 'planned', $6) returning id`,
    [input.clientId, o.name, AD_OBJECTIVE_LABELS[o.objective], endDate, o.daily_budget * o.duration_days, input.actorId]
  );
  const row = await queryOne<{ id: string }>(
    `insert into ad_campaigns
       (client_id, ad_account_asset_id, proposal_id, campaign_id, name, objective, status, spec, currency,
        daily_budget, end_date, autopilot, max_daily_budget, progress, created_by)
     values ($1,$2,$3,$4,$5,$6,'creating',$7,$8,$9,$10,$11,$12,'En cola',$13) returning id`,
    [
      input.clientId,
      input.adAccountAssetId,
      input.proposalId,
      legacy?.id ?? null,
      o.name,
      o.objective,
      JSON.stringify(o),
      input.currency,
      o.daily_budget,
      endDate,
      input.autopilot,
      Math.max(input.maxDailyBudget, o.daily_budget),
      input.actorId,
    ]
  );
  const id = row!.id;
  for (const [i, ad] of o.ads.entries()) {
    await query(
      `insert into ad_campaign_ads (ad_campaign_id, position, source, source_ref, label, primary_text, headline)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [id, i, ad.source, ad.source_ref, ad.label ?? null, ad.primary_text, ad.headline]
    );
  }
  await logEvent(
    id,
    "created",
    `Elegiste la campaña. Presupuesto ${formatMoney(o.daily_budget, input.currency)}/día por ${o.duration_days} días (hasta ${endDate}).`,
    { option: o.name },
    input.actorId
  );
  return id;
}

export async function enqueueBuild(adCampaignId: string): Promise<void> {
  const boss = await getBoss();
  await boss.send(ADS_BUILD_JOB, { id: adCampaignId }, { singletonKey: `ads-build-${adCampaignId}`, singletonSeconds: 60, retryLimit: 0 });
}

const LEGACY_STATUS: Record<string, string> = { active: "active", paused: "paused", ended: "ended", review: "planned" };

async function syncLegacy(c: AdCampaignRow, status: string): Promise<void> {
  if (!c.campaign_id) return;
  await query("update campaigns set status = $2::campaign_status, meta_campaign_id = coalesce(meta_campaign_id, $3) where id = $1", [
    c.campaign_id,
    LEGACY_STATUS[status] ?? "planned",
    c.meta_campaign_id,
  ]);
}

/** Activa, pausa o termina la campaña en Meta y en el panel. actorId null = la IA. */
export async function setCampaignState(id: string, state: "active" | "paused" | "ended", actorId: string | null, reason: string): Promise<void> {
  const c = await getAdCampaign(id);
  if (!c) throw new Error("No existe esa campaña.");
  if (!c.meta_campaign_id) throw new Error("La campaña todavía no está creada en Meta.");
  if (state === "active" && !["review", "paused"].includes(c.status)) throw new Error("Esta campaña no se puede activar ahora.");
  if (state === "paused" && c.status !== "active") throw new Error("La campaña no está activa.");
  if (state === "ended" && c.status === "ended") return;

  const token = await tokenForClient(c.client_id);
  await metaPost(c.meta_campaign_id, token, { status: state === "active" ? "ACTIVE" : "PAUSED" });

  await query(
    `update ad_campaigns set status = $2, updated_at = now(),
       activated_at = case when $2 = 'active' and activated_at is null then now() else activated_at end,
       approved_by = case when $2 = 'active' and approved_by is null then $3 else approved_by end,
       approved_at = case when $2 = 'active' and approved_at is null then now() else approved_at end
     where id = $1`,
    [id, state, actorId]
  );
  await syncLegacy(c, state);
  const verb = state === "active" ? (c.status === "review" ? "Campaña activada" : "Campaña reanudada") : state === "paused" ? "Campaña pausada" : "Campaña terminada";
  await logEvent(id, state === "active" ? "activated" : state, `${verb}. ${reason}`.trim(), null, actorId);
}

/** Cambia el presupuesto diario (vive en el conjunto de anuncios). */
export async function changeDailyBudget(
  id: string,
  newBudget: number,
  actorId: string | null,
  reason: string,
  opts: { enforceCap?: boolean } = {}
): Promise<void> {
  const c = await getAdCampaign(id);
  if (!c) throw new Error("No existe esa campaña.");
  if (!c.meta_adset_id) throw new Error("La campaña todavía no está creada en Meta.");
  if (opts.enforceCap && newBudget > c.max_daily_budget) throw new Error("Supera el tope diario del piloto automático.");
  if (newBudget === c.daily_budget) return;

  const token = await tokenForClient(c.client_id);
  await metaPost(c.meta_adset_id, token, { daily_budget: toMinorUnits(newBudget, c.currency) });
  // Si la persona sube el presupuesto por encima del tope, el tope acompaña (lo decidio ella).
  await query(
    `update ad_campaigns set daily_budget = $2, max_daily_budget = greatest(max_daily_budget, $2),
       last_budget_change_at = now(), updated_at = now() where id = $1`,
    [id, newBudget]
  );
  await logEvent(
    id,
    "budget",
    `Presupuesto diario: ${formatMoney(c.daily_budget, c.currency)} → ${formatMoney(newBudget, c.currency)}. ${reason}`.trim(),
    { from: c.daily_budget, to: newBudget },
    actorId
  );
}

export async function setAdState(adId: string, state: "active" | "paused", actorId: string | null, reason: string): Promise<void> {
  const ad = await queryOne<AdRow>("select * from ad_campaign_ads where id = $1", [adId]);
  if (!ad?.meta_ad_id) throw new Error("Ese anuncio todavía no está creado en Meta.");
  const c = await getAdCampaign(ad.ad_campaign_id);
  if (!c) throw new Error("No existe esa campaña.");
  if (state === "paused") {
    const others = await queryOne<{ n: number }>(
      "select count(*)::int as n from ad_campaign_ads where ad_campaign_id = $1 and status = 'active' and id <> $2",
      [ad.ad_campaign_id, adId]
    );
    if ((others?.n ?? 0) === 0) throw new Error("Es el único anuncio activo: para frenar todo, pausá la campaña.");
  }
  const token = await tokenForClient(c.client_id);
  await metaPost(ad.meta_ad_id, token, { status: state === "active" ? "ACTIVE" : "PAUSED" });
  await query("update ad_campaign_ads set status = $2 where id = $1", [adId, state]);
  const name = ad.headline || ad.label || `Anuncio ${ad.position + 1}`;
  await logEvent(
    ad.ad_campaign_id,
    state === "paused" ? "ad_paused" : "ad_resumed",
    `${state === "paused" ? "Anuncio pausado" : "Anuncio reactivado"}: "${name}". ${reason}`.trim(),
    { ad_id: adId },
    actorId
  );
}

export async function updateAutopilot(
  id: string,
  input: { autopilot: boolean; max_daily_budget: number; max_change_pct: number; total_budget: number | null; end_date: string | null },
  actorId: string
): Promise<void> {
  const c = await getAdCampaign(id);
  if (!c) throw new Error("No existe esa campaña.");
  if (input.max_daily_budget < c.daily_budget) throw new Error("El tope diario no puede ser menor al presupuesto actual. Bajá primero el presupuesto.");
  await query(
    `update ad_campaigns set autopilot = $2, max_daily_budget = $3, max_change_pct = $4, total_budget = $5, end_date = $6, updated_at = now()
     where id = $1`,
    [id, input.autopilot, input.max_daily_budget, input.max_change_pct, input.total_budget, input.end_date]
  );
  const parts = [
    input.autopilot !== c.autopilot ? (input.autopilot ? "Piloto automático encendido" : "Piloto automático apagado") : null,
    input.max_daily_budget !== c.max_daily_budget ? `tope diario ${formatMoney(input.max_daily_budget, c.currency)}` : null,
    input.max_change_pct !== c.max_change_pct ? `cambio máximo ${input.max_change_pct}%` : null,
    input.total_budget !== c.total_budget ? (input.total_budget ? `gasto total máximo ${formatMoney(input.total_budget, c.currency)}` : "sin tope de gasto total") : null,
    input.end_date !== c.end_date ? (input.end_date ? `termina el ${input.end_date}` : "sin fecha de fin") : null,
  ].filter(Boolean);
  if (parts.length) await logEvent(id, "settings", `${parts.join(", ")}.`.replace(/^./, (ch) => ch.toUpperCase()), null, actorId);
}

// ---------------------------------------------------------------------------
// Resultados

interface InsightRow {
  ad_id?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  inline_link_clicks?: string;
  ctr?: string;
  frequency?: string;
  actions?: { action_type: string; value: string }[];
  video_thruplay_watched_actions?: { action_type: string; value: string }[];
}

const BASE_INSIGHT_FIELDS = "ad_id,spend,impressions,reach,clicks,inline_link_clicks,ctr,frequency,actions";
// ThruPlay ya no figura en la lista de campos de insights de la doc: se pide
// y, si Meta lo rechaza, se vuelve a pedir sin el.
const INSIGHT_FIELDS = `${BASE_INSIGHT_FIELDS},video_thruplay_watched_actions`;

function actionSum(list: { action_type: string; value: string }[] | undefined, types: string[]): number {
  return (list ?? []).filter((a) => types.includes(a.action_type)).reduce((s, a) => s + Number(a.value || 0), 0);
}

/** El "resultado" de cada objetivo, sacado de las acciones de Meta. */
export function resultsFor(objective: AdObjective, row: InsightRow): number {
  if (objective === "whatsapp") return actionSum(row.actions, ["onsite_conversion.messaging_conversation_started_7d"]);
  if (objective === "video_views") {
    // ThruPlay (15 s o el video completo); si Meta no lo da, reproducciones de 3 s.
    return actionSum(row.video_thruplay_watched_actions, ["video_view"]) || actionSum(row.actions, ["video_view"]);
  }
  return actionSum(row.actions, ["landing_page_view"]) || Number(row.inline_link_clicks ?? 0) || actionSum(row.actions, ["link_click"]);
}

export function toStats(objective: AdObjective, row: InsightRow | undefined): CampaignStats {
  const spend = Number(row?.spend ?? 0);
  const results = row ? resultsFor(objective, row) : 0;
  return {
    spend,
    results,
    cost_per_result: results > 0 ? Math.round((spend / results) * 100) / 100 : null,
    impressions: Number(row?.impressions ?? 0),
    reach: Number(row?.reach ?? 0),
    clicks: Number(row?.clicks ?? 0),
    ctr: row?.ctr != null ? Number(row.ctr) : null,
    frequency: row?.frequency != null ? Number(row.frequency) : null,
  };
}

async function insights(objectId: string, token: string, level: "campaign" | "ad", range: { since: string; until: string } | "maximum"): Promise<InsightRow[]> {
  const params: Record<string, string> = { level, fields: INSIGHT_FIELDS, limit: "100" };
  if (range === "maximum") params.date_preset = "maximum";
  else params.time_range = JSON.stringify(range);
  try {
    const res = await metaGet<{ data: InsightRow[] }>(`${objectId}/insights`, token, params);
    return res.data ?? [];
  } catch (err) {
    if (!(err instanceof MetaApiError) || err.code !== 100) throw err;
    const res = await metaGet<{ data: InsightRow[] }>(`${objectId}/insights`, token, { ...params, fields: BASE_INSIGHT_FIELDS });
    return res.data ?? [];
  }
}

function daysAgo(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** Trae de Meta los resultados totales y de los ultimos 3 dias, de la campaña y de cada anuncio. */
export async function refreshStats(id: string): Promise<{ campaign: CampaignStats; ads: Map<string, CampaignStats> }> {
  const c = await getAdCampaign(id);
  if (!c?.meta_campaign_id) throw new Error("La campaña todavía no está creada en Meta.");
  const token = await tokenForClient(c.client_id);

  const [total, recent, perAd, adStates, campaignState] = await Promise.all([
    insights(c.meta_campaign_id, token, "campaign", "maximum"),
    insights(c.meta_campaign_id, token, "campaign", { since: daysAgo(2), until: daysAgo(0) }),
    insights(c.meta_campaign_id, token, "ad", "maximum"),
    metaGet<{ data: { id: string; effective_status?: string; ad_review_feedback?: { global?: Record<string, string> } }[] }>(
      `${c.meta_campaign_id}/ads`,
      token,
      { fields: "id,effective_status,ad_review_feedback", limit: "50" }
    ).catch(() => ({ data: [] })),
    metaGet<{ effective_status?: string }>(c.meta_campaign_id, token, { fields: "effective_status" }).catch(() => ({ effective_status: undefined })),
  ]);

  const stats = toStats(c.objective, total[0]);
  const recentStats = toStats(c.objective, recent[0]);
  stats.recent = { spend: recentStats.spend, results: recentStats.results };
  stats.effective_status = campaignState.effective_status;

  const ads = await getAds(id);
  const byAd = new Map<string, CampaignStats>();
  for (const ad of ads) {
    if (!ad.meta_ad_id) continue;
    const s = toStats(c.objective, perAd.find((r) => r.ad_id === ad.meta_ad_id));
    const state = adStates.data.find((x) => x.id === ad.meta_ad_id);
    s.effective_status = state?.effective_status;
    const feedback = state?.ad_review_feedback?.global;
    s.review_feedback = feedback ? Object.values(feedback).join(" ") : null;
    if (s.review_feedback && !stats.review_feedback) stats.review_feedback = s.review_feedback;
    byAd.set(ad.id, s);
    await query("update ad_campaign_ads set stats = $2 where id = $1", [ad.id, JSON.stringify(s)]);
  }

  await query("update ad_campaigns set stats = $2, stats_updated_at = now() where id = $1", [id, JSON.stringify(stats)]);
  log.info("ads stats refreshed", { id, spend: stats.spend, results: stats.results });
  return { campaign: stats, ads: byAd };
}
