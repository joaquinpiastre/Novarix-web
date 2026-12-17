"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { requirePermission, requireAnyPermission } from "@/lib/auth/requirePermission";
import { requireClientAccess } from "@/lib/auth/requireClientAccess";
import { can } from "@/lib/auth/permissions";
import { recordAudit } from "@/lib/audit/log";
import { getClientIp } from "@/lib/utils/request";
import { invalidate } from "@/lib/adplatforms/cache";
import { getAdAccount, metaConnectionHealth, metaTokenFor, type MetaConnectionHealth } from "@/lib/adplatforms/accounts";
import { getClientAdsDashboard, platformErrorText } from "@/lib/adplatforms/dashboard";
import { metaListAdAccounts, metaListPages, metaReadAccount } from "@/lib/adplatforms/meta";
import { digits, googleCustomerInfo, googleListClientAccounts, isGoogleAdsConfigured } from "@/lib/adplatforms/google";
import type { AdsDashboard } from "@/lib/adplatforms/types";
import { analyzeClient } from "@/lib/ads/optimizer/analyze";
import { applyRecommendation, BUDGET_KINDS, dismissRecommendation, getRecommendation } from "@/lib/ads/optimizer/apply";
import { getAdsSettings, isGlobalKillOn, saveAdsSettings, setGlobalKill } from "@/lib/ads/optimizer/settings";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function errorText(err: unknown, fallback: string): string {
  const digest = (err as { digest?: string } | null)?.digest;
  if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT")) throw err;
  return err instanceof Error ? platformErrorText(err) : fallback;
}

/** Ver la pauta del cliente: el equipo con acceso al cliente (marketing: solo los suyos). */
async function viewer(clientId: string) {
  const session = await requireAnyPermission(["ads.manage", "clients.manage"]);
  if (!uuid.safeParse(clientId).success) throw new Error("Cliente inválido.");
  await requireClientAccess(clientId);
  return session;
}

async function manager(clientId: string) {
  const session = await requirePermission("ads.manage");
  if (!uuid.safeParse(clientId).success) throw new Error("Cliente inválido.");
  await requireClientAccess(clientId);
  return session;
}

function revalidate(clientId: string) {
  revalidatePath(`/clients/${clientId}`);
  revalidatePath("/marketing/campanas");
}

// ---------------------------------------------------------------------------
// Tablero en vivo

export async function loadAdsDashboard(clientId: string, from: string, to: string, fresh = false): Promise<Result<{ dashboard: AdsDashboard }>> {
  try {
    await viewer(clientId);
    if (!isoDate.safeParse(from).success || !isoDate.safeParse(to).success || from > to) return { error: "Rango de fechas inválido." };
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    if (days > 400) return { error: "El rango máximo es de 13 meses." };
    return { dashboard: await getClientAdsDashboard(clientId, from, to, { fresh }) };
  } catch (err) {
    return { error: errorText(err, "No se pudieron traer las métricas.") };
  }
}

export async function loadMetaHealth(clientId: string): Promise<Result<{ health: MetaConnectionHealth }>> {
  try {
    await viewer(clientId);
    return { health: await metaConnectionHealth(clientId, { fresh: true }) };
  } catch (err) {
    return { error: errorText(err, "No se pudo verificar la conexión.") };
  }
}

// ---------------------------------------------------------------------------
// Vincular cuentas publicitarias

export interface LinkableOptions {
  accounts: { id: string; name: string; currency: string; usedBy: string | null }[];
  pages: { id: string; name: string; instagramId: string | null; instagramName: string | null }[];
}

export async function listLinkableAccounts(clientId: string, platform: "meta" | "google"): Promise<Result<LinkableOptions>> {
  try {
    await manager(clientId);
    const used = await query<{ external_id: string; name: string }>(
      "select a.external_id, c.name from ad_accounts a join clients c on c.id = a.client_id where a.platform = $1 and a.client_id <> $2",
      [platform, clientId]
    );
    const usedBy = new Map(used.map((u) => [u.external_id, u.name]));
    if (platform === "meta") {
      const token = await metaTokenFor({ client_id: clientId, meta_asset_id: null });
      const [accounts, pages] = await Promise.all([metaListAdAccounts(token), metaListPages(token)]);
      return {
        accounts: accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency, usedBy: usedBy.get(a.id) ?? null })),
        pages: pages.map((p) => ({ id: p.id, name: p.name, instagramId: p.instagram?.id ?? null, instagramName: p.instagram?.username ?? null })),
      };
    }
    if (!isGoogleAdsConfigured()) return { error: "Google Ads no está configurado en el servidor (variables GOOGLE_ADS_*)." };
    const accounts = await googleListClientAccounts();
    return { accounts: accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency, usedBy: usedBy.get(a.id) ?? null })), pages: [] };
  } catch (err) {
    return { error: errorText(err, "No se pudieron listar las cuentas.") };
  }
}

const linkSchema = z.object({
  platform: z.enum(["meta", "google"]),
  external_id: z.string().trim().min(3).max(40),
  page_id: z.string().trim().max(40).nullable().default(null),
  page_name: z.string().trim().max(200).nullable().default(null),
  instagram_id: z.string().trim().max(40).nullable().default(null),
});

export async function linkAdAccount(clientId: string, input: z.input<typeof linkSchema>): Promise<Result> {
  try {
    const { userId } = await manager(clientId);
    const parsed = linkSchema.safeParse(input);
    if (!parsed.success) return { error: "Datos inválidos." };
    const d = parsed.data;
    const externalId = d.platform === "meta" ? d.external_id.replace(/^act_/, "").replace(/\D/g, "") : digits(d.external_id);
    if (!externalId) return { error: "El ID de la cuenta no es válido." };
    const taken = await queryOne<{ name: string; client_id: string }>(
      "select c.name, a.client_id from ad_accounts a join clients c on c.id = a.client_id where a.platform = $1 and a.external_id = $2",
      [d.platform, externalId]
    );
    if (taken && taken.client_id !== clientId) return { error: `Esa cuenta ya está vinculada a ${taken.name}.` };
    if (taken) return { error: "Esa cuenta ya está vinculada a este cliente." };

    let info: { name: string; currency: string; timezone: string | null };
    let assetId: string | null = null;
    if (d.platform === "meta") {
      if (!d.page_id) return { error: "Elegí la página de Facebook con la que se publican los anuncios." };
      const token = await metaTokenFor({ client_id: clientId, meta_asset_id: null });
      info = await metaReadAccount(externalId, token);
      const asset = await queryOne<{ id: string }>(
        "select id from meta_assets where client_id = $1 and asset_type = 'ad_account' and external_id = $2 order by active desc, created_at desc limit 1",
        [clientId, externalId]
      );
      assetId = asset?.id ?? null;
    } else {
      if (!isGoogleAdsConfigured()) return { error: "Google Ads no está configurado en el servidor (variables GOOGLE_ADS_*)." };
      info = await googleCustomerInfo(externalId);
    }
    const row = await queryOne<{ id: string }>(
      `insert into ad_accounts (client_id, platform, external_id, name, currency, timezone, access, meta_asset_id, meta_page_id, meta_page_name, meta_instagram_id, last_checked_at, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now(), $12) returning id`,
      [
        clientId,
        d.platform,
        externalId,
        info.name,
        info.currency,
        info.timezone,
        d.platform === "meta" ? "client_connection" : "mcc",
        assetId,
        d.platform === "meta" ? d.page_id : null,
        d.platform === "meta" ? d.page_name : null,
        d.platform === "meta" ? d.instagram_id : null,
        userId,
      ]
    );
    await recordAudit({
      actorId: userId,
      action: `ads.${d.platform}.link_account`,
      entityType: "ad_account",
      entityId: row!.id,
      after: { client_id: clientId, external_id: externalId, name: info.name, currency: info.currency, page_id: d.page_id },
      ip: getClientIp(),
    });
    revalidate(clientId);
    return {};
  } catch (err) {
    return { error: errorText(err, "No se pudo vincular la cuenta.") };
  }
}

export async function updateMetaPage(accountId: string, input: { page_id: string; page_name: string; instagram_id: string | null }): Promise<Result> {
  try {
    const acc = uuid.safeParse(accountId).success ? await getAdAccount(accountId) : null;
    if (!acc || acc.platform !== "meta") return { error: "Cuenta inválida." };
    const { userId } = await manager(acc.client_id);
    await query("update ad_accounts set meta_page_id = $2, meta_page_name = $3, meta_instagram_id = $4 where id = $1", [
      accountId,
      input.page_id.slice(0, 40),
      input.page_name.slice(0, 200),
      input.instagram_id?.slice(0, 40) ?? null,
    ]);
    await recordAudit({
      actorId: userId,
      action: "ads.meta.set_page",
      entityType: "ad_account",
      entityId: accountId,
      before: { page_id: acc.meta_page_id },
      after: { page_id: input.page_id, instagram_id: input.instagram_id },
      ip: getClientIp(),
    });
    revalidate(acc.client_id);
    return {};
  } catch (err) {
    return { error: errorText(err, "No se pudo guardar.") };
  }
}

export async function unlinkAdAccount(accountId: string): Promise<Result> {
  try {
    const acc = uuid.safeParse(accountId).success ? await getAdAccount(accountId) : null;
    if (!acc) return { error: "Cuenta inválida." };
    const { userId } = await manager(acc.client_id);
    const live = await queryOne("select 1 from ad_campaigns where ad_account_id = $1 and status in ('creating', 'active')", [accountId]);
    if (live) return { error: "Hay campañas activas o creándose en esta cuenta. Pausalas primero." };
    await query("delete from ad_accounts where id = $1", [accountId]);
    invalidate(`ads:${accountId}:`);
    await recordAudit({ actorId: userId, action: `ads.${acc.platform}.unlink_account`, entityType: "ad_account", entityId: accountId, before: { external_id: acc.external_id, name: acc.name }, ip: getClientIp() });
    revalidate(acc.client_id);
    return {};
  } catch (err) {
    return { error: errorText(err, "No se pudo desvincular.") };
  }
}

// ---------------------------------------------------------------------------
// Optimizador

export async function analyzeNow(clientId: string): Promise<Result<{ recommendations: number; alerts: number; autoApplied: string[]; errors: string[] }>> {
  try {
    const { userId } = await manager(clientId);
    const r = await analyzeClient(clientId, { source: "manual", actorId: userId });
    revalidate(clientId);
    return { recommendations: r.recommendations, alerts: r.alerts, autoApplied: r.autoApplied, errors: r.errors.map((e) => `${e.account}: ${e.message}`) };
  } catch (err) {
    return { error: errorText(err, "No se pudo analizar.") };
  }
}

export async function approveRecommendation(id: string): Promise<Result<{ message: string }>> {
  try {
    const rec = uuid.safeParse(id).success ? await getRecommendation(id) : null;
    if (!rec) return { error: "No existe esa recomendación." };
    const { userId, profile } = await manager(rec.client_id);
    if (BUDGET_KINDS.includes(rec.kind) && !can(profile, "ads.activate")) return { error: "Los cambios de presupuesto los aprueba un admin." };
    const res = await applyRecommendation(id, { actorId: userId, source: "recommendation", ip: getClientIp() });
    revalidate(rec.client_id);
    return res.ok ? { message: res.message } : { error: res.message };
  } catch (err) {
    return { error: errorText(err, "No se pudo aplicar.") };
  }
}

export async function discardRecommendation(id: string): Promise<Result> {
  try {
    const rec = uuid.safeParse(id).success ? await getRecommendation(id) : null;
    if (!rec) return { error: "No existe esa recomendación." };
    const { userId } = await manager(rec.client_id);
    const ok = await dismissRecommendation(id, userId);
    if (ok) await recordAudit({ actorId: userId, action: "ads.recommendation.dismiss", entityType: "ad_recommendation", entityId: id, before: { kind: rec.kind, target: rec.target_name }, ip: getClientIp() });
    revalidate(rec.client_id);
    return ok ? {} : { error: "La recomendación ya no está pendiente." };
  } catch (err) {
    return { error: errorText(err, "No se pudo descartar.") };
  }
}

// ---------------------------------------------------------------------------
// Configuración y piloto automático

const settingsSchema = z.object({
  monthly_budget: z.number().positive().max(10_000_000_000).nullable().optional(),
  max_change_pct: z.number().int().min(5).max(50).optional(),
  autopilot_enabled: z.boolean().optional(),
  min_spend_to_judge: z.number().positive().max(100_000_000).nullable().optional(),
  weekly_report: z.boolean().optional(),
  weekly_report_share: z.boolean().optional(),
});

/** Presupuesto mensual, % máximo y piloto: solo admin (ads.autopilot). Reporte semanal y gasto mínimo: el equipo. */
export async function saveAdsClientSettings(clientId: string, input: z.input<typeof settingsSchema>): Promise<Result> {
  try {
    const { userId, profile } = await manager(clientId);
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
    const d = parsed.data;
    const adminOnly = d.monthly_budget !== undefined || d.max_change_pct !== undefined || d.autopilot_enabled === true;
    if (adminOnly && !can(profile, "ads.autopilot")) return { error: "El presupuesto mensual y el piloto automático los configura un admin." };
    const before = await getAdsSettings(clientId);
    if (d.autopilot_enabled && !(d.monthly_budget ?? before.monthly_budget)) {
      return { error: "Para prender el piloto automático primero cargá el presupuesto mensual máximo." };
    }
    const after = await saveAdsSettings(clientId, d, userId);
    await recordAudit({ actorId: userId, action: "ads.settings", entityType: "ads_client_settings", entityId: clientId, before, after, ip: getClientIp() });
    revalidate(clientId);
    return {};
  } catch (err) {
    return { error: errorText(err, "No se pudo guardar.") };
  }
}

/** Apagado de emergencia del cliente: cualquiera del equipo de pauta puede APAGAR el piloto (prenderlo, solo un admin). */
export async function emergencyStopClient(clientId: string): Promise<Result> {
  try {
    const { userId } = await manager(clientId);
    const before = await getAdsSettings(clientId);
    await saveAdsSettings(clientId, { autopilot_enabled: false }, userId);
    await recordAudit({ actorId: userId, action: "ads.autopilot.emergency_stop", entityType: "ads_client_settings", entityId: clientId, before: { autopilot_enabled: before.autopilot_enabled }, after: { autopilot_enabled: false }, ip: getClientIp() });
    revalidate(clientId);
    return {};
  } catch (err) {
    return { error: errorText(err, "No se pudo apagar.") };
  }
}

/** Apagado de emergencia global: activarlo puede cualquiera con ads.manage; desactivarlo, solo un admin. */
export async function setGlobalAutopilotKill(on: boolean): Promise<Result> {
  try {
    const { userId, profile } = await requirePermission("ads.manage");
    if (!on && !can(profile, "ads.autopilot")) return { error: "Solo un admin puede volver a habilitar los pilotos automáticos." };
    const before = await isGlobalKillOn();
    await setGlobalKill(on, userId);
    await recordAudit({ actorId: userId, action: on ? "ads.autopilot.global_kill_on" : "ads.autopilot.global_kill_off", entityType: "ads_global_settings", entityId: "1", before: { kill: before }, after: { kill: on }, ip: getClientIp() });
    revalidatePath("/marketing/campanas");
    return {};
  } catch (err) {
    return { error: errorText(err, "No se pudo cambiar.") };
  }
}
