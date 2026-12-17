import "server-only";
import { query, queryOne } from "@/lib/db";
import { getAdAccount, metaTokenFor, type AdAccountRow } from "@/lib/adplatforms/accounts";
import { applyAdChange, type ChangeSource } from "@/lib/adplatforms/changes";
import { platformErrorText } from "@/lib/adplatforms/dashboard";
import { fromMinor, metaGetObject, metaRead, metaSetDailyBudget, metaSetStatus } from "@/lib/adplatforms/meta";
import { digits, gaql, googleAddNegative, googleCampaignBudget, googleSetAdStatus, googleSetBudget, googleSetCampaignStatus } from "@/lib/adplatforms/google";
import { formatAdMoney } from "@/lib/adplatforms/types";
import type { RecKind } from "./rules";

// Ejecuta una recomendación en la plataforma (aprobada por una persona o por
// el piloto automático). Antes de tocar nada vuelve a leer el valor en vivo:
// si cambió desde el análisis, no la aplica (podría estar desactualizada).

export interface RecommendationRow {
  id: string;
  client_id: string;
  ad_account_id: string | null;
  platform: "meta" | "google";
  kind: RecKind;
  target_level: string;
  target_id: string;
  target_name: string | null;
  campaign_external_id: string | null;
  campaign_name: string | null;
  current_value: number | null;
  proposed_value: number | null;
  payload: Record<string, unknown>;
  reason: string;
  explanation: string | null;
  metrics: Record<string, unknown>;
  source: "rule" | "cap";
  status: "pending" | "applied" | "dismissed" | "failed" | "expired";
  auto: boolean;
  decided_by: string | null;
  decided_at: string | null;
  error: string | null;
  created_at: string;
}

export const REC_COLUMNS = `id, client_id, ad_account_id, platform, kind, target_level, target_id, target_name, campaign_external_id, campaign_name,
  current_value::float8 as current_value, proposed_value::float8 as proposed_value, payload, reason, explanation, metrics, source, status, auto,
  decided_by, decided_at::text, error, created_at::text`;

export async function getRecommendation(id: string): Promise<RecommendationRow | null> {
  return queryOne<RecommendationRow>(`select ${REC_COLUMNS} from ad_recommendations where id = $1`, [id]);
}

/** Cambios de presupuesto: los aprueba solo un admin (igual que activar). */
export const BUDGET_KINDS: RecKind[] = ["raise_budget", "lower_budget"];

class StaleError extends Error {}

async function syncPanelBudget(campaignExternalId: string | null, amount: number) {
  if (!campaignExternalId) return;
  await query(
    `update ad_campaigns set daily_budget = $2, max_daily_budget = greatest(coalesce(max_daily_budget, 0), $2), updated_at = now()
     where draft is not null and external->>'campaign_id' = $1`,
    [campaignExternalId, amount]
  );
}

async function syncPanelStatus(campaignExternalId: string | null) {
  if (!campaignExternalId) return;
  await query(
    `update ad_campaigns set status = 'paused', updated_at = now()
     where status = 'active' and (external->>'campaign_id' = $1 or meta_campaign_id = $1)`,
    [campaignExternalId]
  );
}

async function execute(rec: RecommendationRow, acc: AdAccountRow, actorId: string | null, source: ChangeSource, ip: string | null): Promise<string> {
  const currency = acc.currency ?? "ARS";
  const base = { actorId, account: acc, source, ip, entityName: rec.target_name };

  switch (rec.kind) {
    case "pause_ad": {
      if (acc.platform === "meta") {
        const token = await metaTokenFor(acc);
        const ad = await metaGetObject<{ effective_status?: string; adset_id?: string }>(rec.target_id, token, "effective_status,adset_id");
        if (ad.effective_status !== "ACTIVE") throw new StaleError("El anuncio ya no está activo.");
        const siblings = await metaRead<{ data: { id: string; effective_status?: string }[] }>(`${ad.adset_id}/ads`, token, { fields: "id,effective_status", limit: "100" });
        if (siblings.data.filter((s) => s.effective_status === "ACTIVE").length <= 1) throw new StaleError("Es el último anuncio activo del conjunto: no se pausa.");
        await applyAdChange({ ...base, action: "set_status", entityType: "ad", entityId: rec.target_id, before: { status: "ACTIVE" }, after: { status: "PAUSED" } }, () =>
          metaSetStatus(rec.target_id, token, "PAUSED")
        );
      } else {
        const group = String(rec.payload.group_id ?? "");
        if (group) {
          const rows = await gaql(acc.external_id, `SELECT ad_group_ad.resource_name FROM ad_group_ad WHERE ad_group.id = ${digits(group)} AND ad_group_ad.status = 'ENABLED'`);
          if (!rows.some((r) => r.adGroupAd?.resourceName === rec.target_id)) throw new StaleError("El anuncio ya no está activo.");
          if (rows.length <= 1) throw new StaleError("Es el último anuncio activo del grupo: no se pausa.");
        }
        await applyAdChange({ ...base, action: "set_status", entityType: "ad", entityId: rec.target_id, before: { status: "ENABLED" }, after: { status: "PAUSED" } }, () =>
          googleSetAdStatus(acc.external_id, rec.target_id, "PAUSED")
        );
      }
      return `Anuncio "${rec.target_name}" pausado.`;
    }

    case "pause_campaign": {
      const id = rec.target_id;
      if (acc.platform === "meta") {
        const token = await metaTokenFor(acc);
        await applyAdChange({ ...base, action: "set_status", entityType: "campaign", entityId: id, before: { status: "ACTIVE" }, after: { status: "PAUSED" } }, () =>
          metaSetStatus(id, token, "PAUSED")
        );
      } else {
        await applyAdChange({ ...base, action: "set_status", entityType: "campaign", entityId: id, before: { status: "ENABLED" }, after: { status: "PAUSED" } }, () =>
          googleSetCampaignStatus(acc.external_id, id, "PAUSED")
        );
      }
      await syncPanelStatus(id);
      return `Campaña "${rec.target_name}" pausada.`;
    }

    case "raise_budget":
    case "lower_budget": {
      const proposed = rec.proposed_value;
      const expected = rec.current_value;
      if (proposed == null || expected == null) throw new StaleError("Faltan los valores del presupuesto.");
      const check = (live: number | null) => {
        if (live == null) throw new StaleError("No se encontró el presupuesto diario actual.");
        if (Math.abs(live - expected) > Math.max(1, expected * 0.02)) {
          throw new StaleError(`El presupuesto cambió desde el análisis (ahora es ${formatAdMoney(live, currency)}). Volvé a analizar.`);
        }
      };
      if (acc.platform === "meta") {
        const token = await metaTokenFor(acc);
        const obj = await metaGetObject<{ daily_budget?: string }>(rec.target_id, token, "daily_budget");
        check(fromMinor(obj.daily_budget, currency));
        await applyAdChange(
          { ...base, action: "set_budget", entityType: rec.target_level === "meta_adset" ? "adset" : "campaign", entityId: rec.target_id, before: { daily_budget: expected }, after: { daily_budget: proposed } },
          () => metaSetDailyBudget(rec.target_id, token, proposed, currency)
        );
        if (rec.target_level === "meta_campaign") await syncPanelBudget(rec.campaign_external_id, proposed);
      } else {
        const live = rec.campaign_external_id ? await googleCampaignBudget(acc.external_id, rec.campaign_external_id) : null;
        check(live?.amount ?? null);
        await applyAdChange(
          { ...base, action: "set_budget", entityType: "budget", entityId: rec.target_id, before: { daily_budget: expected }, after: { daily_budget: proposed } },
          () => googleSetBudget(acc.external_id, live!.resource, proposed)
        );
        await syncPanelBudget(rec.campaign_external_id, proposed);
      }
      return `Presupuesto de "${rec.target_name}": ${formatAdMoney(expected, currency)} → ${formatAdMoney(proposed, currency)} por día.`;
    }

    case "add_negative": {
      const term = String(rec.payload.term ?? "").trim();
      if (!term || !rec.campaign_external_id) throw new StaleError("Falta el término de búsqueda.");
      await applyAdChange({ ...base, action: "add_negative", entityType: "keyword", entityId: rec.campaign_external_id, entityName: rec.campaign_name, after: { negative: term, match: "EXACT" } }, () =>
        googleAddNegative(acc.external_id, rec.campaign_external_id!, term)
      );
      return `"${term}" agregada como palabra clave negativa (exacta) en "${rec.campaign_name}".`;
    }

    case "rotate_creative":
      // No hay acción automática: se sube un creativo nuevo a mano. Aprobar = marcarla como hecha.
      return "Marcada como hecha (el creativo nuevo se sube a mano).";
  }
}

export interface ApplyResult {
  ok: boolean;
  message: string;
}

export async function applyRecommendation(id: string, opts: { actorId: string | null; source: ChangeSource; ip?: string | null }): Promise<ApplyResult> {
  // Se "toma" la recomendación para que dos personas (o el piloto) no la apliquen dos veces.
  const claimed = await queryOne<{ id: string }>("update ad_recommendations set status = 'applied', decided_at = now() where id = $1 and status = 'pending' returning id", [id]);
  if (!claimed) return { ok: false, message: "La recomendación ya no está pendiente." };
  const rec = (await getRecommendation(id))!;
  try {
    if (!rec.ad_account_id) throw new StaleError("La cuenta publicitaria ya no está vinculada.");
    const acc = await getAdAccount(rec.ad_account_id);
    if (!acc) throw new StaleError("La cuenta publicitaria ya no está vinculada.");
    const message = await execute(rec, acc, opts.actorId, opts.source, opts.ip ?? null);
    await query("update ad_recommendations set decided_by = $2, auto = $3, error = null where id = $1", [id, opts.actorId, opts.source === "autopilot"]);
    return { ok: true, message };
  } catch (err) {
    const message = err instanceof StaleError ? err.message : platformErrorText(err);
    await query("update ad_recommendations set status = $2, decided_by = $3, error = $4, auto = $5 where id = $1", [
      id,
      err instanceof StaleError ? "expired" : "failed",
      opts.actorId,
      message,
      opts.source === "autopilot",
    ]);
    return { ok: false, message };
  }
}

export async function dismissRecommendation(id: string, actorId: string): Promise<boolean> {
  const row = await queryOne<{ id: string }>(
    "update ad_recommendations set status = 'dismissed', decided_by = $2, decided_at = now() where id = $1 and status = 'pending' returning id",
    [id, actorId]
  );
  return Boolean(row);
}
