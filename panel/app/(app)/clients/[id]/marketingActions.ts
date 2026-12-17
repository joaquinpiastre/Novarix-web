"use server";

import { revalidatePath } from "next/cache";
import { query, queryOne } from "@/lib/db";
import { notifyClientApproval } from "@/lib/marketing/contentItems";
import { requireClientAccess } from "@/lib/auth/requireClientAccess";
import { recordAudit } from "@/lib/audit/log";
import { getClientIp } from "@/lib/utils/request";
import { CHECKLIST_ITEMS } from "@/lib/marketing/checklist";
import type {
  CampaignStatus,
  ContentStatus,
  Deliverable,
  MarketingPlanStatus,
} from "@/lib/types/domain";

export interface ActionState {
  error?: string;
  /** createMarketingPlan: id del plan creado (la pantalla cierra el formulario y avisa). */
  createdId?: string;
}

// ===== Plan de marketing =====

export async function createMarketingPlan(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const client_id = String(formData.get("client_id") ?? "");
  const { userId: actorId } = await requireClientAccess(client_id);

  const period_start = String(formData.get("period_start") ?? "");
  const period_end = String(formData.get("period_end") ?? "");
  if (!period_start || !period_end) return { error: "Completá el período del plan." };
  if (period_end < period_start) return { error: "La fecha \"Hasta\" tiene que ser posterior a \"Desde\"." };

  const objectives = String(formData.get("objectives") ?? "").trim() || null;
  const target_audience = String(formData.get("target_audience") ?? "").trim() || null;
  const value_proposition = String(formData.get("value_proposition") ?? "").trim() || null;
  const budgetRaw = String(formData.get("budget_ads") ?? "").trim();
  const budget_ads = budgetRaw ? Number(budgetRaw.replace(",", ".")) : null;
  if (budget_ads != null && (!Number.isFinite(budget_ads) || budget_ads < 0)) return { error: "El presupuesto tiene que ser un número." };
  const channels = String(formData.get("channels") ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  const deliverables: Deliverable[] = [];
  const formats = formData.getAll("deliverable_format");
  const counts = formData.getAll("deliverable_committed");
  formats.forEach((format, i) => {
    const committed = Number(counts[i] ?? 0);
    if (String(format).trim() && committed > 0) {
      deliverables.push({ format: String(format).trim(), committed });
    }
  });

  const [row] = await query<{ id: string }>(
    `insert into marketing_plans
       (client_id, period_start, period_end, objectives, target_audience, value_proposition, budget_ads, channels, deliverables, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
    [
      client_id,
      period_start,
      period_end,
      objectives,
      target_audience,
      value_proposition,
      budget_ads,
      channels,
      JSON.stringify(deliverables),
      actorId,
    ]
  );

  await recordAudit({
    actorId,
    action: "marketing_plans.create",
    entityType: "marketing_plan",
    entityId: row.id,
    after: { client_id, period_start, period_end },
    ip: getClientIp(),
  });

  revalidatePath(`/clients/${client_id}`);
  return { createdId: row.id };
}

/** Activa un plan: pasa a "En ejecución" y el que estaba activo se cierra (hay un solo plan vigente). */
export async function activateMarketingPlan(id: string, clientId: string): Promise<{ error?: string }> {
  const { userId: actorId } = await requireClientAccess(clientId);
  const plan = await queryOne<{ client_id: string }>("select client_id from marketing_plans where id = $1", [id]);
  if (!plan || plan.client_id !== clientId) return { error: "No existe ese plan." };
  await query("update marketing_plans set status = 'closed', updated_at = now() where client_id = $1 and status = 'active' and id <> $2", [clientId, id]);
  await query(
    `update marketing_plans set status = 'active', updated_at = now(),
       approved_by = coalesce(approved_by, $2), approved_at = coalesce(approved_at, now())
     where id = $1`,
    [id, actorId]
  );
  await recordAudit({ actorId, action: "marketing_plans.activate", entityType: "marketing_plan", entityId: id, after: { client_id: clientId }, ip: getClientIp() });
  revalidatePath(`/clients/${clientId}`);
  return {};
}

/** Elimina un plan (ej. borradores duplicados). Las piezas de contenido quedan, sin plan asociado. */
export async function deleteMarketingPlan(id: string, clientId: string): Promise<{ error?: string }> {
  const { userId: actorId } = await requireClientAccess(clientId);
  const plan = await queryOne<{ client_id: string; status: string; period_start: string; period_end: string }>(
    "select client_id, status::text as status, period_start, period_end from marketing_plans where id = $1",
    [id]
  );
  if (!plan || plan.client_id !== clientId) return { error: "No existe ese plan." };
  await query("delete from marketing_plans where id = $1", [id]);
  await recordAudit({ actorId, action: "marketing_plans.delete", entityType: "marketing_plan", entityId: id, before: plan, ip: getClientIp() });
  revalidatePath(`/clients/${clientId}`);
  return {};
}

export async function updateMarketingPlanStatus(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const client_id = String(formData.get("client_id") ?? "");
  const status = String(formData.get("status") ?? "") as MarketingPlanStatus;
  const { userId: actorId } = await requireClientAccess(client_id);
  if (!id || !status) return;

  const approving = status === "approved";
  await query(
    `update marketing_plans set status = $1, updated_at = now()${
      approving ? ", approved_by = $3, approved_at = now()" : ""
    } where id = $2`,
    approving ? [status, id, actorId] : [status, id]
  );

  await recordAudit({
    actorId,
    action: "marketing_plans.status",
    entityType: "marketing_plan",
    entityId: id,
    after: { status },
    ip: getClientIp(),
  });
  revalidatePath(`/clients/${client_id}`);
}

// ===== Checklist =====

export async function toggleChecklistItem(formData: FormData): Promise<void> {
  const client_id = String(formData.get("client_id") ?? "");
  const item_key = String(formData.get("item_key") ?? "");
  const completed = formData.get("completed") === "true";
  const { userId: actorId } = await requireClientAccess(client_id);
  if (!CHECKLIST_ITEMS.some((i) => i.key === item_key)) return;

  await query(
    `insert into client_checklist (client_id, item_key, completed, completed_at, updated_by, updated_at)
     values ($1, $2, $3, case when $3 then now() else null end, $4, now())
     on conflict (client_id, item_key)
     do update set completed = $3, completed_at = case when $3 then now() else null end, updated_by = $4, updated_at = now()`,
    [client_id, item_key, completed, actorId]
  );

  revalidatePath(`/clients/${client_id}`);
}

// ===== Contenido =====

export async function updateContentStatus(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const client_id = String(formData.get("client_id") ?? "");
  const status = String(formData.get("status") ?? "") as ContentStatus;
  await requireClientAccess(client_id);
  if (!id || !status) return;

  const setPublished = status === "publicado";
  await query(
    `update content_items set status = $1, updated_at = now()${
      setPublished ? ", published_at = coalesce(published_at, now())" : ""
    } where id = $2 and client_id = $3`,
    [status, id, client_id]
  );

  if (status === "aprobacion_cliente") {
    const item = await queryOne<{ title: string }>("select title from content_items where id = $1", [id]);
    if (item) await notifyClientApproval(client_id, item.title);
  }

  revalidatePath(`/clients/${client_id}`);
}

// ===== Campañas =====

export async function createCampaign(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const client_id = String(formData.get("client_id") ?? "");
  const { userId: actorId } = await requireClientAccess(client_id);

  const name = String(formData.get("name") ?? "").trim();
  const channel = String(formData.get("channel") ?? "").trim();
  if (!name || !channel) return { error: "Completá nombre y canal." };

  const objective = String(formData.get("objective") ?? "").trim() || null;
  const start_date = String(formData.get("start_date") ?? "") || null;
  const end_date = String(formData.get("end_date") ?? "") || null;
  const budgetRaw = String(formData.get("budget") ?? "").trim();
  const budget = budgetRaw ? Number(budgetRaw) : null;

  await query(
    `insert into campaigns (client_id, name, objective, channel, start_date, end_date, budget, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [client_id, name, objective, channel, start_date, end_date, budget, actorId]
  );

  revalidatePath(`/clients/${client_id}`);
  return {};
}

export async function updateCampaignStatus(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const client_id = String(formData.get("client_id") ?? "");
  const status = String(formData.get("status") ?? "") as CampaignStatus;
  await requireClientAccess(client_id);
  if (!id || !status) return;
  await query("update campaigns set status = $1 where id = $2", [status, id]);
  revalidatePath(`/clients/${client_id}`);
}

// ===== Kit de marca =====

export async function saveBrandKit(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const client_id = String(formData.get("client_id") ?? "");
  await requireClientAccess(client_id);

  const logo_url = String(formData.get("logo_url") ?? "").trim() || null;
  const color_palette = String(formData.get("color_palette") ?? "").trim() || null;
  const fonts = String(formData.get("fonts") ?? "").trim() || null;
  const tone_of_voice = String(formData.get("tone_of_voice") ?? "").trim() || null;
  const references_url = String(formData.get("references_url") ?? "").trim() || null;
  const canva_url = String(formData.get("canva_url") ?? "").trim() || null;
  // Ficha de marca para la IA (campañas, reportes, contenido).
  const text = (name: string, max = 3000) => String(formData.get(name) ?? "").trim().slice(0, max) || null;
  const ideal_audience = text("ideal_audience");
  const star_products = text("star_products");
  const differentiators = text("differentiators");
  const historical_results = text("historical_results");
  const banned_words = Array.from(
    new Set(
      String(formData.get("banned_words") ?? "")
        .split(/[,\n]/)
        .map((w) => w.trim())
        .filter((w) => w.length > 0 && w.length <= 60)
    )
  ).slice(0, 100);

  await query(
    `insert into brand_kits (client_id, logo_url, color_palette, fonts, tone_of_voice, references_url, canva_url,
       ideal_audience, star_products, differentiators, banned_words, historical_results, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now())
     on conflict (client_id) do update set
       logo_url=$2, color_palette=$3, fonts=$4, tone_of_voice=$5, references_url=$6, canva_url=$7,
       ideal_audience=$8, star_products=$9, differentiators=$10, banned_words=$11, historical_results=$12, updated_at=now()`,
    [client_id, logo_url, color_palette, fonts, tone_of_voice, references_url, canva_url,
      ideal_audience, star_products, differentiators, banned_words, historical_results]
  );

  revalidatePath(`/clients/${client_id}`);
  return {};
}

