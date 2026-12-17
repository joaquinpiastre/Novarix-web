"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { requirePermission } from "@/lib/auth/requirePermission";
import { requireClientAccess } from "@/lib/auth/requireClientAccess";
import { can, type Permission } from "@/lib/auth/permissions";
import { recordAudit } from "@/lib/audit/log";
import { getClientIp } from "@/lib/utils/request";
import { aiErrorMessage, isAiConfigured } from "@/lib/ai/client";
import { checkAiLimit } from "@/lib/trends/settings";
import { allowedObjectives, listCreatives, loadAdSetup } from "@/lib/ads/setup";
import { generateProposal } from "@/lib/ads/propose";
import { AD_OBJECTIVES, type Proposal, type ProposalOption } from "@/lib/ads/schema";
import {
  changeDailyBudget,
  createAdCampaign,
  enqueueBuild,
  refreshStats,
  setAdState,
  setCampaignState,
  updateAutopilot,
} from "@/lib/ads/manage";
import { metaErrorText } from "@/lib/ads/graph";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

const uuid = z.string().uuid();

function revalidate(id?: string) {
  revalidatePath("/marketing/campanas");
  if (id) revalidatePath(`/marketing/campanas/${id}`);
}

const proposeSchema = z.object({
  client_id: uuid,
  objective: z.enum(AD_OBJECTIVES).nullable(),
  creative: z.string().max(200).nullable(),
  daily_budget: z.number().positive().max(100_000_000).nullable(),
  duration_days: z.number().int().min(1).max(90).nullable(),
  instructions: z.string().max(3000).default(""),
});

/** La IA propone 2 o 3 campañas para el cliente. Queda guardado para poder elegir despues. */
export async function proposeCampaigns(input: z.input<typeof proposeSchema>): Promise<Result<{ proposalId: string; proposal: Proposal }>> {
  const { userId, profile } = await requirePermission("ads.manage");
  const parsed = proposeSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  const d = parsed.data;
  await requireClientAccess(d.client_id);
  if (!isAiConfigured()) return { error: "La IA todavía no está configurada (falta ANTHROPIC_API_KEY)." };
  const limit = await checkAiLimit(userId, profile.role);
  if (limit) return { error: limit };

  const loaded = await loadAdSetup(d.client_id);
  if ("error" in loaded) return { error: loaded.error };
  const setup = loaded.setup;
  const allowed = allowedObjectives(setup).filter((o) => o.available).map((o) => o.objective);
  if (!allowed.length) return { error: allowedObjectives(setup)[0]?.reason ?? "Falta conectar la página del cliente." };
  if (d.objective && !allowed.includes(d.objective)) return { error: "Ese objetivo no está disponible para este cliente." };

  const creatives = await listCreatives(setup);
  if (!creatives.length) return { error: "El cliente no tiene publicaciones ni videos para promocionar. Subí un video a la Biblioteca o sincronizá Instagram." };
  if (d.creative && !creatives.some((c) => `${c.source}:${c.ref}` === d.creative)) return { error: "No se encontró la pieza elegida." };

  let proposal: Proposal;
  try {
    proposal = await generateProposal(
      setup,
      creatives,
      { objective: d.objective, creative: d.creative, dailyBudget: d.daily_budget, durationDays: d.duration_days, instructions: d.instructions },
      allowed,
      userId
    );
  } catch (err) {
    return { error: err instanceof Error && err.message.startsWith("La IA") ? err.message : aiErrorMessage(err) };
  }

  const row = await queryOne<{ id: string }>(
    "insert into ad_proposals (client_id, request, result, created_by) values ($1, $2, $3, $4) returning id",
    [d.client_id, JSON.stringify(d), JSON.stringify(proposal), userId]
  );
  return { proposalId: row!.id, proposal };
}

const createSchema = z.object({
  proposal_id: uuid,
  option_index: z.number().int().min(0).max(2),
  daily_budget: z.number().positive().max(100_000_000),
  duration_days: z.number().int().min(1).max(90),
  max_daily_budget: z.number().positive().max(100_000_000),
  autopilot: z.boolean(),
  whatsapp_greeting: z.string().max(300).optional(),
  link_url: z.string().max(1000).optional(),
});

/** Crea en Meta (en pausa) la opcion elegida. La creacion sigue en segundo plano. */
export async function createFromOption(input: z.input<typeof createSchema>): Promise<Result<{ id: string }>> {
  const { userId } = await requirePermission("ads.manage");
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  const d = parsed.data;

  const proposal = await queryOne<{ client_id: string; result: Proposal }>("select client_id, result from ad_proposals where id = $1", [d.proposal_id]);
  if (!proposal) return { error: "Esa propuesta ya no existe. Pedí opciones de nuevo." };
  await requireClientAccess(proposal.client_id);
  const option = proposal.result.options[d.option_index];
  if (!option) return { error: "Opción inválida." };

  const loaded = await loadAdSetup(proposal.client_id);
  if ("error" in loaded) return { error: loaded.error };
  const setup = loaded.setup;
  if (!setup.canManageAds) {
    return { error: "Falta el permiso para crear anuncios. Reconectá Facebook en la pestaña Métricas del cliente y aceptá todos los permisos." };
  }
  if (d.daily_budget < setup.minDailyBudget) return { error: `El presupuesto diario mínimo de esta cuenta es ${setup.minDailyBudget} ${setup.adAccount.currency}.` };
  if (d.max_daily_budget < d.daily_budget) return { error: "El tope diario del piloto automático no puede ser menor al presupuesto diario." };

  const final: ProposalOption = {
    ...option,
    daily_budget: d.daily_budget,
    duration_days: d.duration_days,
    whatsapp_greeting: d.whatsapp_greeting?.trim() || option.whatsapp_greeting,
    link_url: d.link_url?.trim() || option.link_url,
  };
  if (final.objective === "traffic" && !/^https?:\/\//.test(final.link_url)) return { error: "Poné la URL de destino (https://…)." };

  const id = await createAdCampaign({
    clientId: proposal.client_id,
    proposalId: d.proposal_id,
    adAccountAssetId: setup.adAccount.assetId,
    currency: setup.adAccount.currency,
    option: final,
    maxDailyBudget: d.max_daily_budget,
    // El piloto por campaña se retiró: ahora es por cliente (pestaña Pauta) y solo lo prende un admin.
    autopilot: false,
    actorId: userId,
  });
  await recordAudit({
    actorId: userId,
    action: "ads.create",
    entityType: "ad_campaign",
    entityId: id,
    after: { client_id: proposal.client_id, name: final.name, objective: final.objective, daily_budget: final.daily_budget, duration_days: final.duration_days },
    ip: getClientIp(),
  });
  await enqueueBuild(id);
  revalidate();
  return { id };
}

/**
 * Permiso + acceso al cliente de la campaña (marketing solo ve los clientes
 * que tiene asignados). Activar, reanudar y cambiar presupuestos (gastar
 * plata) es solo del admin: permiso ads.activate.
 */
async function loadCampaign(id: string, permission: Permission = "ads.manage"): Promise<{ userId: string; error: string | null }> {
  const { userId, profile } = await requirePermission("ads.manage");
  if (!uuid.safeParse(id).success) return { userId, error: "Campaña inválida." };
  const row = await queryOne<{ id: string; client_id: string }>("select id, client_id from ad_campaigns where id = $1", [id]);
  if (!row) return { userId, error: "No existe esa campaña." };
  await requireClientAccess(row.client_id);
  if (!can(profile, permission)) return { userId, error: "Solo un admin puede activar campañas o cambiar presupuestos." };
  return { userId, error: null };
}

/** Empieza a gastar: activa la campaña en Meta. */
export async function activateCampaign(id: string): Promise<Result> {
  const { userId, error } = await loadCampaign(id, "ads.activate");
  if (error) return { error };
  try {
    await setCampaignState(id, "active", userId, "La activaste desde el panel.");
  } catch (err) {
    return { error: metaErrorText(err) };
  }
  await recordAudit({ actorId: userId, action: "ads.activate", entityType: "ad_campaign", entityId: id, ip: getClientIp() });
  revalidate(id);
  return {};
}

export async function pauseCampaign(id: string): Promise<Result> {
  const { userId, error } = await loadCampaign(id);
  if (error) return { error };
  try {
    await setCampaignState(id, "paused", userId, "La pausaste desde el panel.");
  } catch (err) {
    return { error: metaErrorText(err) };
  }
  await recordAudit({ actorId: userId, action: "ads.pause", entityType: "ad_campaign", entityId: id, ip: getClientIp() });
  revalidate(id);
  return {};
}

export async function endCampaign(id: string): Promise<Result> {
  const { userId, error } = await loadCampaign(id);
  if (error) return { error };
  try {
    await setCampaignState(id, "ended", userId, "La terminaste desde el panel.");
  } catch (err) {
    return { error: metaErrorText(err) };
  }
  await recordAudit({ actorId: userId, action: "ads.end", entityType: "ad_campaign", entityId: id, ip: getClientIp() });
  revalidate(id);
  return {};
}

export async function retryBuild(id: string): Promise<Result> {
  const { userId, error } = await loadCampaign(id);
  if (error) return { error };
  const row = await queryOne<{ status: string }>("select status from ad_campaigns where id = $1", [id]);
  if (row?.status !== "failed" && row?.status !== "creating") return { error: "La campaña ya está creada." };
  await query("update ad_campaigns set status = 'creating', last_error = null, updated_at = now() where id = $1", [id]);
  await enqueueBuild(id);
  await recordAudit({ actorId: userId, action: "ads.retry", entityType: "ad_campaign", entityId: id, ip: getClientIp() });
  revalidate(id);
  return {};
}

export async function setBudget(id: string, dailyBudget: number): Promise<Result> {
  const { userId, error } = await loadCampaign(id, "ads.activate");
  if (error) return { error };
  if (!Number.isFinite(dailyBudget) || dailyBudget <= 0) return { error: "Poné un presupuesto válido." };
  try {
    await changeDailyBudget(id, Math.round(dailyBudget), userId, "Lo cambiaste desde el panel.");
  } catch (err) {
    return { error: err instanceof Error && !("code" in err) ? err.message : metaErrorText(err) };
  }
  await recordAudit({ actorId: userId, action: "ads.budget", entityType: "ad_campaign", entityId: id, after: { daily_budget: dailyBudget }, ip: getClientIp() });
  revalidate(id);
  return {};
}

const autopilotSchema = z.object({
  autopilot: z.boolean(),
  max_daily_budget: z.number().positive().max(100_000_000),
  max_change_pct: z.number().int().min(5).max(50),
  total_budget: z.number().positive().max(1_000_000_000).nullable(),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

export async function saveAutopilot(id: string, input: z.input<typeof autopilotSchema>): Promise<Result> {
  const { userId, error } = await loadCampaign(id, "ads.autopilot");
  if (error) return { error };
  const parsed = autopilotSchema.safeParse({ ...input, autopilot: false });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  try {
    await updateAutopilot(id, parsed.data, userId);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "No se pudo guardar." };
  }
  await recordAudit({ actorId: userId, action: "ads.autopilot", entityType: "ad_campaign", entityId: id, after: parsed.data, ip: getClientIp() });
  revalidate(id);
  return {};
}

export async function toggleAd(adId: string, state: "active" | "paused"): Promise<Result> {
  const { userId } = await requirePermission("ads.manage");
  if (!uuid.safeParse(adId).success) return { error: "Anuncio inválido." };
  const ad = await queryOne<{ ad_campaign_id: string }>("select ad_campaign_id from ad_campaign_ads where id = $1", [adId]);
  if (!ad) return { error: "No existe ese anuncio." };
  const access = await loadCampaign(ad.ad_campaign_id, state === "active" ? "ads.activate" : "ads.manage");
  if (access.error) return { error: access.error };
  try {
    await setAdState(adId, state, userId, state === "paused" ? "Lo pausaste desde el panel." : "Lo reactivaste desde el panel.");
  } catch (err) {
    return { error: err instanceof Error && !("code" in err) ? err.message : metaErrorText(err) };
  }
  await recordAudit({ actorId: userId, action: `ads.ad_${state}`, entityType: "ad_campaign_ad", entityId: adId, ip: getClientIp() });
  revalidate(ad.ad_campaign_id);
  return {};
}

export async function refreshCampaign(id: string): Promise<Result> {
  const { error } = await loadCampaign(id);
  if (error) return { error };
  try {
    await refreshStats(id);
  } catch (err) {
    return { error: metaErrorText(err) };
  }
  revalidate(id);
  return {};
}
