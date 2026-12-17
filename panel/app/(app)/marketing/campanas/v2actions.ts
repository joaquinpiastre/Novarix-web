"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { requirePermission } from "@/lib/auth/requirePermission";
import { requireClientAccess } from "@/lib/auth/requireClientAccess";
import { can } from "@/lib/auth/permissions";
import { recordAudit } from "@/lib/audit/log";
import { getClientIp } from "@/lib/utils/request";
import { isAiConfigured } from "@/lib/ai/client";
import { checkAiLimit } from "@/lib/trends/settings";
import { getAdAccount, listClientAdAccounts, metaConnectionHealth } from "@/lib/adplatforms/accounts";
import { isGoogleAdsConfigured } from "@/lib/adplatforms/google";
import { accountBlock, platformErrorText } from "@/lib/adplatforms/dashboard";
import { PLATFORM_LABELS, type AdPlatform } from "@/lib/adplatforms/types";
import { generateDrafts } from "@/lib/ads/generate";
import { createDraftCampaign, deleteDraft, enqueueV2Build, getV2Campaign, saveDraft, setV2State } from "@/lib/ads/campaigns";
import { draftProblems, draftSchema, generateRequestSchema, totalSpendOf, type CampaignDraft } from "@/lib/ads/draft";
import { formatMoney } from "@/lib/ads/schema";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

const uuid = z.string().uuid();

/** Los redirect() de los controles de acceso se dejan pasar (no son errores para mostrar). */
function errorText(err: unknown, fallback: string): string {
  const digest = (err as { digest?: string } | null)?.digest;
  if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT")) throw err;
  return err instanceof Error ? platformErrorText(err) : fallback;
}

function revalidate(id?: string, clientId?: string) {
  revalidatePath("/marketing/campanas");
  if (id) revalidatePath(`/marketing/campanas/${id}`);
  if (clientId) revalidatePath(`/clients/${clientId}`);
}

async function bannedWords(clientId: string): Promise<string[]> {
  const row = await queryOne<{ banned_words: string[] | null }>("select banned_words from brand_kits where client_id = $1", [clientId]);
  return row?.banned_words ?? [];
}

/** Campaña + acceso al cliente (marketing solo los clientes que tiene asignados). */
async function loadV2(id: string) {
  const session = await requirePermission("ads.manage");
  if (!uuid.safeParse(id).success) throw new Error("Campaña inválida.");
  const c = await getV2Campaign(id);
  if (!c) throw new Error("No existe esa campaña.");
  await requireClientAccess(c.client_id);
  return { ...session, c };
}

// ---------------------------------------------------------------------------
// Generar con IA

export async function generateCampaignDrafts(input: unknown): Promise<Result<{ results: { platform: AdPlatform; id?: string; error?: string }[] }>> {
  const { userId, profile } = await requirePermission("ads.manage");
  const parsed = generateRequestSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisá los datos del formulario." };
  const req = parsed.data;
  await requireClientAccess(req.client_id);
  if (req.end_date && req.end_date < req.start_date) return { error: "La fecha de fin es anterior a la de inicio." };
  if (req.budget_mode === "total" && !req.end_date) return { error: "Con presupuesto total hace falta la fecha de fin." };
  if (req.destination_type === "whatsapp" && !req.whatsapp.trim()) return { error: "Poné el número de WhatsApp de destino." };
  if (req.destination_type === "website" && !req.destination_url.trim()) return { error: "Poné la página de destino (landing)." };
  if (!isAiConfigured()) return { error: "La IA todavía no está configurada (falta ANTHROPIC_API_KEY)." };
  const limit = await checkAiLimit(userId, profile.role);
  if (limit) return { error: limit };

  const wanted: AdPlatform[] = req.platforms === "both" ? ["meta", "google"] : [req.platforms];
  const accounts = await listClientAdAccounts(req.client_id);
  const results: { platform: AdPlatform; id?: string; error?: string }[] = [];
  const targets: { platform: AdPlatform; currency: string; account: (typeof accounts)[number] }[] = [];
  for (const p of wanted) {
    const acc = accounts.find((a) => a.platform === p);
    if (!acc) {
      results.push({ platform: p, error: `Falta vincular la cuenta de ${PLATFORM_LABELS[p]} en la pestaña Pauta del cliente.` });
      continue;
    }
    if (p === "google" && !isGoogleAdsConfigured()) {
      results.push({ platform: p, error: "Google Ads no está configurado en el servidor (variables GOOGLE_ADS_*)." });
      continue;
    }
    if (p === "google" && req.destination_type === "whatsapp" && !req.destination_url.trim()) {
      results.push({ platform: p, error: "Google Búsqueda necesita una página web de destino: poné la landing además del WhatsApp." });
      continue;
    }
    targets.push({ platform: p, currency: acc.currency ?? "ARS", account: acc });
  }
  if (targets.length) {
    const drafts = await generateDrafts(req, targets.map(({ platform, currency }) => ({ platform, currency })), userId);
    for (const d of drafts) {
      const target = targets.find((t) => t.platform === d.platform)!;
      if (!d.draft) {
        results.push({ platform: d.platform, error: d.error ?? "La IA no pudo armar la campaña." });
        continue;
      }
      const id = await createDraftCampaign({ clientId: req.client_id, account: target.account, draft: d.draft, actorId: userId });
      await recordAudit({
        actorId: userId,
        action: "ads.draft.create",
        entityType: "ad_campaign",
        entityId: id,
        after: { client_id: req.client_id, platform: d.platform, name: d.draft.name, goal: d.draft.goal, budget: d.draft.budget },
        ip: getClientIp(),
      });
      results.push({ platform: d.platform, id });
    }
  }
  revalidate(undefined, req.client_id);
  return { results };
}

// ---------------------------------------------------------------------------
// Borrador

export async function saveCampaignDraft(id: string, draft: CampaignDraft): Promise<Result<{ problems: string[] }>> {
  try {
    const { userId, c } = await loadV2(id);
    const parsed = draftSchema.safeParse(draft);
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisá el borrador." };
    await saveDraft(id, parsed.data, userId);
    revalidate(id);
    return { problems: draftProblems(parsed.data, { bannedWords: await bannedWords(c.client_id) }) };
  } catch (err) {
    return { error: errorText(err, "No se pudo guardar.") };
  }
}

/** "Crear en plataforma": crea todo EN PAUSA (no gasta nada). */
export async function buildCampaign(id: string, draft?: CampaignDraft): Promise<Result> {
  try {
    const { userId, c } = await loadV2(id);
    if (c.status !== "draft" && c.status !== "failed") return { error: "La campaña ya está creada en la plataforma." };
    if (draft) {
      const parsed = draftSchema.safeParse(draft);
      if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisá el borrador." };
      await saveDraft(id, parsed.data, userId);
    }
    const fresh = (await getV2Campaign(id))!;
    const problems = draftProblems(fresh.draft, { bannedWords: await bannedWords(c.client_id) });
    if (problems.length) return { error: `Antes de crearla corregí: ${problems.slice(0, 3).join(" · ")}` };
    if (c.platform === "meta") {
      const health = await metaConnectionHealth(c.client_id, { fresh: true });
      if (!health.connected) return { error: "El cliente no tiene Facebook conectado (pestaña Métricas)." };
      if (health.expired) return { error: "La conexión con Facebook venció. Reconectala en la pestaña Métricas." };
      if (!health.canWrite) return { error: "La conexión con Facebook no tiene permiso para crear anuncios (ads_management). Reconectala y aceptá todos los permisos." };
    } else if (!isGoogleAdsConfigured()) {
      return { error: "Google Ads no está configurado en el servidor (variables GOOGLE_ADS_*)." };
    }
    await enqueueV2Build(id, userId);
    await recordAudit({ actorId: userId, action: "ads.build", entityType: "ad_campaign", entityId: id, after: { platform: c.platform, status: "PAUSED" }, ip: getClientIp() });
    revalidate(id);
    return {};
  } catch (err) {
    return { error: errorText(err, "No se pudo crear.") };
  }
}

export async function deleteCampaignDraft(id: string): Promise<Result> {
  try {
    const { userId, c } = await loadV2(id);
    await deleteDraft(id);
    await recordAudit({ actorId: userId, action: "ads.draft.delete", entityType: "ad_campaign", entityId: id, before: { name: c.name, platform: c.platform }, ip: getClientIp() });
    revalidate(undefined, c.client_id);
    return {};
  } catch (err) {
    return { error: errorText(err, "No se pudo borrar.") };
  }
}

// ---------------------------------------------------------------------------
// Activar / pausar

/** Lo que se va a gastar como máximo, para la confirmación del admin. */
export async function activationSummary(id: string): Promise<Result<{ text: string; total: number | null; daily: number; currency: string; endDate: string | null }>> {
  try {
    const { c } = await loadV2(id);
    const today = new Date().toISOString().slice(0, 10);
    const total = totalSpendOf(c.draft, today);
    return { text: total != null ? formatMoney(total, c.currency) : "Sin fecha de fin", total, daily: c.daily_budget, currency: c.currency, endDate: c.end_date };
  } catch (err) {
    return { error: errorText(err, "Error.") };
  }
}

/** Solo admin: empieza a gastar. */
export async function activateV2Campaign(id: string, confirmedTotal: number | null): Promise<Result> {
  try {
    const { userId, profile, c } = await loadV2(id);
    if (!can(profile, "ads.activate")) return { error: "Solo un admin puede activar campañas." };
    const total = totalSpendOf(c.draft, new Date().toISOString().slice(0, 10));
    // Si el presupuesto cambió mientras se confirmaba, se vuelve a pedir la confirmación.
    if ((total ?? null) !== (confirmedTotal ?? null)) return { error: "El presupuesto cambió. Volvé a confirmar." };
    await setV2State(id, "active", userId, "La activó un admin desde el panel.", { ip: getClientIp() });
    revalidate(id, c.client_id);
    return {};
  } catch (err) {
    return { error: errorText(err, "No se pudo completar.") };
  }
}

export async function pauseV2Campaign(id: string): Promise<Result> {
  try {
    const { userId, c } = await loadV2(id);
    await setV2State(id, "paused", userId, "Pausada desde el panel.", { ip: getClientIp() });
    revalidate(id, c.client_id);
    return {};
  } catch (err) {
    return { error: errorText(err, "No se pudo completar.") };
  }
}

export async function retryV2Build(id: string): Promise<Result> {
  return buildCampaign(id);
}

/** Lista de imágenes y videos de la Biblioteca del cliente (para asignar a los anuncios de Meta). */
export async function listLibraryCreatives(clientId: string): Promise<Result<{ files: { id: string; filename: string; kind: "image" | "video"; folder: string }[] }>> {
  await requirePermission("ads.manage");
  if (!uuid.safeParse(clientId).success) return { error: "Cliente inválido." };
  await requireClientAccess(clientId);
  const rows = await query<{ id: string; filename: string; content_type: string; folder: string }>(
    `select id, filename, content_type, folder from content_files
     where client_id = $1 and status = 'ready' and (content_type like 'image/%' or content_type like 'video/%')
       and content_type not in ('image/svg+xml', 'image/heic', 'image/heif', 'image/vnd.adobe.photoshop')
     order by created_at desc limit 300`,
    [clientId]
  );
  return { files: rows.map((r) => ({ id: r.id, filename: r.filename, folder: r.folder, kind: r.content_type.startsWith("video/") ? "video" : "image" })) };
}

/** Métricas en vivo de la campaña (desde que arrancó, o los últimos 90 días) y anuncios rechazados. */
export async function loadV2Metrics(id: string): Promise<
  Result<{ metrics: import("@/lib/adplatforms/types").NormalizedMetrics | null; status: string | null; rejections: { adName: string; reason: string }[]; from: string; to: string }>
> {
  try {
    const { c } = await loadV2(id);
    const campaignId = c.external.campaign_id;
    if (!campaignId || !c.ad_account_id) return { metrics: null, status: null, rejections: [], from: "", to: "" };
    const acc = await getAdAccount(c.ad_account_id);
    if (!acc) return { error: "La cuenta publicitaria ya no está vinculada." };
    const to = new Date().toISOString().slice(0, 10);
    const ninety = new Date(Date.now() - 89 * 86_400_000).toISOString().slice(0, 10);
    const start = c.start_date ?? c.created_at.slice(0, 10);
    const from = start > ninety ? (start > to ? to : start) : ninety;
    const block = await accountBlock(acc, from, to);
    const row = block.campaigns.find((x) => x.externalId === campaignId) ?? null;
    return {
      metrics: row?.metrics ?? null,
      status: row ? row.effectiveStatus ?? row.status : null,
      rejections: block.rejections.filter((r) => r.campaignName === c.name || (row && r.campaignName === row.name)).map((r) => ({ adName: r.adName, reason: r.reason })),
      from,
      to,
    };
  } catch (err) {
    return { error: errorText(err, "No se pudieron traer las métricas.") };
  }
}
