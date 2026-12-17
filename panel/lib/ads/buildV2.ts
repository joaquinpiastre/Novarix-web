import "server-only";
import { query } from "@/lib/db";
import { log } from "@/lib/log";
import { notify } from "@/lib/notifications/create";
import { getAdAccount } from "@/lib/adplatforms/accounts";
import { platformErrorText } from "@/lib/adplatforms/dashboard";
import { metaRead } from "@/lib/adplatforms/meta";
import { metaTokenFor } from "@/lib/adplatforms/accounts";
import { gaql, normalizeGoogleMetrics, digits } from "@/lib/adplatforms/google";
import { getV2Campaign, setV2State, type V2CampaignRow } from "./campaigns";
import { buildMetaCampaign } from "./createMeta";
import { buildGoogleCampaign } from "./createGoogle";
import { logEvent } from "./manage";
import { formatMoney } from "./schema";
import { PLATFORM_LABELS } from "@/lib/adplatforms/types";

/** Job: crea (o sigue creando) la campaña del borrador en Meta o Google. Siempre queda EN PAUSA. */
export async function buildV2(id: string, actorId: string | null): Promise<void> {
  const c = await getV2Campaign(id);
  if (!c || c.status !== "creating") return;
  const label = PLATFORM_LABELS[c.platform];
  try {
    if (!c.ad_account_id) throw new Error("La campaña no tiene cuenta publicitaria.");
    const account = await getAdAccount(c.ad_account_id);
    if (!account) throw new Error("La cuenta publicitaria ya no está vinculada al cliente.");
    const res = c.platform === "meta" ? await buildMetaCampaign(c, account, actorId) : await buildGoogleCampaign(c, account, actorId);

    await query("update ad_campaigns set status = 'review', progress = null, last_error = null, updated_at = now() where id = $1", [id]);
    if (c.campaign_id) {
      await query("update campaigns set meta_campaign_id = case when $2 = 'meta' then $3 else meta_campaign_id end where id = $1", [
        c.campaign_id,
        c.platform,
        (await getV2Campaign(id))?.external.campaign_id ?? null,
      ]);
    }
    const what = c.platform === "meta" ? `${res.ads} anuncio${res.ads === 1 ? "" : "s"}` : `${res.ads} grupo${res.ads === 1 ? "" : "s"} de anuncios`;
    await logEvent(id, "built", `Creada en ${label}, EN PAUSA: ${what}. No gasta nada hasta que un admin la active.`, null, actorId);
    if (c.created_by) {
      await notify(c.created_by, "ads", `Campaña creada en ${label}: ${c.name}`, "Quedó en pausa. Un admin la tiene que activar.", `/marketing/campanas/${id}`).catch(() => undefined);
    }
  } catch (err) {
    const message = platformErrorText(err);
    log.error("ads build v2 failed", { id, platform: c.platform, err: message });
    const step = (await query<{ progress: string | null }>("select progress from ad_campaigns where id = $1", [id]))[0]?.progress ?? "Creando";
    await query("update ad_campaigns set status = 'failed', last_error = $2, updated_at = now() where id = $1", [id, message]);
    await logEvent(id, "error", `${step}: ${message}`, null, actorId);
  }
}

/** Gasto total de la campaña desde que arrancó (en vivo). */
export async function lifetimeSpend(c: V2CampaignRow): Promise<number | null> {
  if (!c.ad_account_id || !c.external.campaign_id) return null;
  const acc = await getAdAccount(c.ad_account_id);
  if (!acc) return null;
  const from = c.start_date ?? c.created_at.slice(0, 10);
  const to = new Date().toISOString().slice(0, 10);
  if (from > to) return 0;
  if (c.platform === "meta") {
    const res = await metaRead<{ data: { spend?: string }[] }>(`${c.external.campaign_id}/insights`, await metaTokenFor(acc), {
      fields: "spend",
      time_range: JSON.stringify({ since: from, until: to }),
    });
    return Number(res.data[0]?.spend ?? 0);
  }
  const rows = await gaql(
    acc.external_id,
    `SELECT metrics.cost_micros FROM campaign WHERE campaign.id = ${digits(c.external.campaign_id)} AND segments.date BETWEEN '${from}' AND '${to}'`
  );
  return rows.reduce((s, r) => s + normalizeGoogleMetrics(r.metrics).spend, 0);
}

/**
 * Revisión diaria de las campañas nuevas activas: topes duros que nunca se
 * pasan (fecha de fin y gasto total). En Google es lo que corta la campaña,
 * porque las fechas no se mandan a la plataforma.
 */
export async function enforceV2Caps(): Promise<void> {
  const rows = await query<{ id: string }>(
    `select a.id from ad_campaigns a join clients c on c.id = a.client_id
     where a.draft is not null and a.status = 'active' and c.status <> 'eliminado'`
  );
  const today = new Date().toISOString().slice(0, 10);
  for (const r of rows) {
    const c = await getV2Campaign(r.id);
    if (!c) continue;
    try {
      if (c.end_date && today > c.end_date) {
        await setV2State(c.id, "ended", null, `Llegó a la fecha de fin (${c.end_date}).`, { source: "autopilot" });
        if (c.created_by) await notify(c.created_by, "ads", `Terminó la campaña "${c.name}"`, "Llegó a la fecha de fin.", `/marketing/campanas/${c.id}`).catch(() => undefined);
        continue;
      }
      if (c.budget_mode === "total" && c.total_budget) {
        const spend = await lifetimeSpend(c);
        if (spend != null && spend >= c.total_budget) {
          await setV2State(c.id, "ended", null, `Llegó al presupuesto total (${formatMoney(c.total_budget, c.currency)}).`, { source: "autopilot" });
          if (c.created_by) await notify(c.created_by, "ads", `Terminó la campaña "${c.name}"`, "Llegó al presupuesto total.", `/marketing/campanas/${c.id}`).catch(() => undefined);
        }
      }
    } catch (err) {
      log.error("ads v2 caps failed", { id: c.id, err: platformErrorText(err) });
      await logEvent(c.id, "error", `La revisión diaria falló: ${platformErrorText(err)}`).catch(() => undefined);
    }
  }
}
