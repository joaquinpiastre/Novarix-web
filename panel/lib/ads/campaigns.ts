import "server-only";
import { query, queryOne } from "@/lib/db";
import { getBoss, ADS_BUILD_JOB } from "@/lib/jobs/queue";
import { getAdAccount, metaTokenFor, type AdAccountRow } from "@/lib/adplatforms/accounts";
import { applyAdChange } from "@/lib/adplatforms/changes";
import { metaSetStatus } from "@/lib/adplatforms/meta";
import { googleSetCampaignStatus } from "@/lib/adplatforms/google";
import { logEvent } from "./manage";
import { dailyBudgetOf, draftSchema, GOAL_LABELS, totalSpendOf, type CampaignDraft } from "./draft";
import { formatMoney } from "./schema";

// Campañas nuevas (Meta y Google) armadas desde un borrador. Ciclo:
// draft (editable) -> creating (job) -> review (creada EN PAUSA) -> active <-> paused -> ended.
// Si falla la creación queda en failed con el motivo, y se puede corregir y reintentar.

export type V2Status = "draft" | "creating" | "review" | "active" | "paused" | "ended" | "failed";

export interface V2CampaignRow {
  id: string;
  client_id: string;
  platform: "meta" | "google";
  ad_account_id: string | null;
  name: string;
  objective: string;
  status: V2Status;
  draft: CampaignDraft;
  external: Record<string, string>;
  currency: string;
  daily_budget: number;
  total_budget: number | null;
  budget_mode: "daily" | "total";
  start_date: string | null;
  end_date: string | null;
  progress: string | null;
  last_error: string | null;
  campaign_id: string | null;
  activated_at: string | null;
  created_by: string | null;
  created_at: string;
}

const COLUMNS = `id, client_id, platform, ad_account_id, name, objective, status, draft, external, currency,
  daily_budget::float8 as daily_budget, total_budget::float8 as total_budget, budget_mode, start_date::text, end_date::text,
  progress, last_error, campaign_id, activated_at::text, created_by, created_at::text`;

export async function getV2Campaign(id: string): Promise<V2CampaignRow | null> {
  return queryOne<V2CampaignRow>(`select ${COLUMNS} from ad_campaigns where id = $1 and draft is not null`, [id]);
}

/** Guarda un ID externo apenas se crea (así un reintento sigue desde donde quedó y nunca duplica). */
export async function setExternal(id: string, key: string, value: string): Promise<void> {
  await query("update ad_campaigns set external = external || jsonb_build_object($2::text, $3::text), updated_at = now() where id = $1", [id, key, value]);
}

export async function setProgress(id: string, text: string | null): Promise<void> {
  await query("update ad_campaigns set progress = $2, updated_at = now() where id = $1", [id, text]);
}

function budgetColumns(d: CampaignDraft) {
  return {
    daily: dailyBudgetOf(d),
    total: d.budget.mode === "total" ? d.budget.amount : null,
  };
}

export async function createDraftCampaign(input: { clientId: string; account: AdAccountRow; draft: CampaignDraft; actorId: string }): Promise<string> {
  const d = draftSchema.parse(input.draft);
  const b = budgetColumns(d);
  const currency = input.account.currency ?? "ARS";
  // Fila en la lista de campañas del cliente (pestaña Marketing).
  const legacy = await queryOne<{ id: string }>(
    `insert into campaigns (client_id, name, objective, channel, start_date, end_date, budget, status, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, 'planned', $8) returning id`,
    [input.clientId, d.name, GOAL_LABELS[d.goal], d.platform, d.start_date, d.end_date, totalSpendOf(d), input.actorId]
  );
  const row = await queryOne<{ id: string }>(
    `insert into ad_campaigns
       (client_id, platform, ad_account_id, ad_account_asset_id, campaign_id, name, objective, status, spec, draft, currency,
        daily_budget, total_budget, budget_mode, start_date, end_date, autopilot, max_daily_budget, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,'draft','{}'::jsonb,$8,$9,$10,$11,$12,$13,$14,false,$10,$15) returning id`,
    [
      input.clientId,
      d.platform,
      input.account.id,
      input.account.platform === "meta" ? input.account.meta_asset_id : null,
      legacy?.id ?? null,
      d.name,
      d.goal,
      JSON.stringify(d),
      currency,
      b.daily,
      b.total,
      d.budget.mode,
      d.start_date,
      d.end_date,
      input.actorId,
    ]
  );
  await logEvent(row!.id, "created", `La IA armó el borrador para ${d.platform === "meta" ? "Meta" : "Google"}. Revisalo, editalo y crealo en la plataforma (queda en pausa).`, null, input.actorId);
  return row!.id;
}

export async function saveDraft(id: string, draft: CampaignDraft, actorId: string): Promise<void> {
  const c = await getV2Campaign(id);
  if (!c) throw new Error("No existe esa campaña.");
  if (c.status !== "draft" && c.status !== "failed") throw new Error("La campaña ya está creada en la plataforma: el borrador no se puede editar.");
  if (draft.platform !== c.platform) throw new Error("No se puede cambiar la plataforma de un borrador.");
  const d = draftSchema.parse(draft);
  const b = budgetColumns(d);
  await query(
    `update ad_campaigns set draft = $2, name = $3, objective = $4, daily_budget = $5, max_daily_budget = $5, total_budget = $6,
       budget_mode = $7, start_date = $8, end_date = $9, updated_at = now() where id = $1`,
    [id, JSON.stringify(d), d.name, d.goal, b.daily, b.total, d.budget.mode, d.start_date, d.end_date]
  );
  if (c.campaign_id) {
    await query("update campaigns set name = $2, start_date = $3, end_date = $4, budget = $5 where id = $1", [c.campaign_id, d.name, d.start_date, d.end_date, totalSpendOf(d)]);
  }
  await logEvent(id, "draft", "Borrador editado.", null, actorId);
}

export async function enqueueV2Build(id: string, actorId: string): Promise<void> {
  await query("update ad_campaigns set status = 'creating', progress = 'En cola', last_error = null, updated_at = now() where id = $1", [id]);
  const boss = await getBoss();
  await boss.send(ADS_BUILD_JOB, { id, actorId }, { singletonKey: `ads-build-${id}`, singletonSeconds: 60, retryLimit: 0 });
}

async function accountOf(c: V2CampaignRow): Promise<AdAccountRow> {
  if (!c.ad_account_id) throw new Error("La campaña no tiene cuenta publicitaria vinculada.");
  const acc = await getAdAccount(c.ad_account_id);
  if (!acc) throw new Error("La cuenta publicitaria de esta campaña ya no está vinculada al cliente.");
  return acc;
}

const LEGACY_STATUS: Record<string, string> = { active: "active", paused: "paused", ended: "ended", review: "planned" };

/** Activa, pausa o termina la campaña en la plataforma. actorId null = el sistema (piloto automático / fin de fechas). */
export async function setV2State(
  id: string,
  state: "active" | "paused" | "ended",
  actorId: string | null,
  reason: string,
  opts: { source?: "panel" | "autopilot"; ip?: string | null } = {}
): Promise<void> {
  const c = await getV2Campaign(id);
  if (!c) throw new Error("No existe esa campaña.");
  const campaignId = c.external.campaign_id;
  if (!campaignId) throw new Error("La campaña todavía no está creada en la plataforma.");
  if (state === "active" && !["review", "paused"].includes(c.status)) throw new Error("Esta campaña no se puede activar ahora.");
  if (state === "paused" && c.status !== "active") throw new Error("La campaña no está activa.");
  if (state === "ended" && c.status === "ended") return;
  // Nunca se reactiva algo que ya terminó por fecha.
  const today = new Date().toISOString().slice(0, 10);
  if (state === "active" && c.end_date && c.end_date < today) throw new Error("La fecha de fin ya pasó. Duplicá la campaña con fechas nuevas.");

  const acc = await accountOf(c);
  const target = state === "active" ? (c.platform === "meta" ? "ACTIVE" : "ENABLED") : "PAUSED";
  await applyAdChange(
    {
      actorId,
      account: acc,
      action: "set_status",
      entityType: "campaign",
      entityId: campaignId,
      entityName: c.name,
      before: { status: c.status },
      after: { status: state, platform_status: target },
      source: opts.source ?? "panel",
      ip: opts.ip,
    },
    async () => {
      if (c.platform === "meta") await metaSetStatus(campaignId, await metaTokenFor(acc), target as "ACTIVE" | "PAUSED");
      else await googleSetCampaignStatus(acc.external_id, campaignId, target as "ENABLED" | "PAUSED");
    }
  );

  await query(
    `update ad_campaigns set status = $2, updated_at = now(),
       activated_at = case when $2 = 'active' and activated_at is null then now() else activated_at end,
       approved_by = case when $2 = 'active' and approved_by is null then $3 else approved_by end,
       approved_at = case when $2 = 'active' and approved_at is null then now() else approved_at end
     where id = $1`,
    [id, state, actorId]
  );
  if (c.campaign_id) await query("update campaigns set status = $2::campaign_status where id = $1", [c.campaign_id, LEGACY_STATUS[state] ?? "planned"]);
  const verb = state === "active" ? (c.status === "review" ? "Campaña activada" : "Campaña reanudada") : state === "paused" ? "Campaña pausada" : "Campaña terminada";
  const spend = state === "active" ? totalSpendOf(c.draft, today) : null;
  await logEvent(
    id,
    state === "active" ? "activated" : state,
    `${verb}. ${reason}${spend != null ? ` Gasto máximo hasta el fin: ${formatMoney(spend, c.currency)}.` : ""}`.trim(),
    null,
    actorId
  );
}

/** Borra un borrador que nunca se creó en la plataforma. */
export async function deleteDraft(id: string): Promise<void> {
  const c = await getV2Campaign(id);
  if (!c) return;
  if (c.status !== "draft" && !(c.status === "failed" && !c.external.campaign_id)) {
    throw new Error("Solo se pueden borrar borradores que no se crearon en la plataforma.");
  }
  await query("delete from ad_campaigns where id = $1", [id]);
  if (c.campaign_id) await query("delete from campaigns where id = $1", [c.campaign_id]);
}
