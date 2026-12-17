import "server-only";
import { query, queryOne } from "@/lib/db";
import { log } from "@/lib/log";
import { metaGet } from "@/lib/meta/client";
import { getSignedInlineUrl } from "@/lib/storage/s3";
import { notify } from "@/lib/notifications/create";
import { isTransientMetaError, metaErrorText, metaPost } from "./graph";
import { getAdCampaign, getAds, logEvent, type AdCampaignRow, type AdRow } from "./manage";
import { toMinorUnits } from "./money";
import { loadAdSetup, type AdSetup } from "./setup";
import { formatMoney, type AdObjective, type ProposalOption } from "./schema";

// Crea en Meta la campaña elegida: campaña (en PAUSA) -> conjunto de anuncios
// (publico, presupuesto, fechas) -> por cada pieza, el creativo y el anuncio.
// Cada id se guarda apenas se crea, asi un reintento sigue desde donde quedo
// y nunca duplica nada. Como la campaña queda en pausa, no gasta hasta que
// una persona la active desde el panel.

/** Como se arma cada objetivo en Meta (objetivos ODAX). */
export const OBJECTIVE_CONFIG: Record<
  AdObjective,
  { objective: string; optimization_goal: string; billing_event: string; destination_type?: string }
> = {
  whatsapp: { objective: "OUTCOME_ENGAGEMENT", optimization_goal: "CONVERSATIONS", billing_event: "IMPRESSIONS", destination_type: "WHATSAPP" },
  // La guia de anuncios de video recomienda Engagement + ON_VIDEO + THRUPLAY (menor costo por reproduccion).
  video_views: { objective: "OUTCOME_ENGAGEMENT", optimization_goal: "THRUPLAY", billing_event: "IMPRESSIONS", destination_type: "ON_VIDEO" },
  traffic: { objective: "OUTCOME_TRAFFIC", optimization_goal: "LANDING_PAGE_VIEWS", billing_event: "IMPRESSIONS", destination_type: "WEBSITE" },
};

class BuildStepError extends Error {
  constructor(
    public step: string,
    public cause: unknown
  ) {
    super(`${step}: ${metaErrorText(cause)}`);
  }
}

async function progress(id: string, text: string): Promise<void> {
  await query("update ad_campaigns set progress = $2, updated_at = now() where id = $1", [id, text]);
}

async function step<T>(id: string, label: string, fn: () => Promise<T>): Promise<T> {
  await progress(id, label);
  try {
    return await fn();
  } catch (err) {
    throw new BuildStepError(label, err);
  }
}

// ---------------------------------------------------------------------------
// Publico

interface GeoResult {
  key: string;
  name: string;
  type: string;
  country_code?: string;
  region?: string;
}

/** Busca la ciudad en Meta (primero en el pais de la cuenta). */
async function findCity(name: string, token: string, country: string): Promise<GeoResult | null> {
  const search = (params: Record<string, string>) =>
    metaGet<{ data: GeoResult[] }>("search", token, { type: "adgeolocation", location_types: JSON.stringify(["city"]), q: name, limit: "5", ...params })
      .then((r) => r.data ?? [])
      .catch(() => [] as GeoResult[]);
  const local = await search({ country_code: country });
  return local[0] ?? (await search({}))[0] ?? null;
}

async function findInterest(name: string, token: string): Promise<{ id: string; name: string } | null> {
  const res = await metaGet<{ data: { id: string; name: string }[] }>("search", token, { type: "adinterest", q: name, limit: "3", locale: "es_LA" }).catch(
    () => ({ data: [] })
  );
  return res.data?.[0] ? { id: res.data[0].id, name: res.data[0].name } : null;
}

export interface TargetingResult {
  targeting: Record<string, unknown>;
  notes: string[];
}

export interface AudienceInput {
  cities: { name: string; radius_km: number }[];
  age_min: number;
  age_max: number;
  gender: "all" | "men" | "women";
  interests: string[];
}

export async function buildTargeting(spec: ProposalOption, token: string, country = "AR"): Promise<TargetingResult> {
  return buildAudienceTargeting(spec.audience, token, country);
}

/** Público de Meta (ciudades con radio, edad, género, intereses) a partir de nombres legibles. */
export async function buildAudienceTargeting(a: AudienceInput, token: string, country = "AR"): Promise<TargetingResult> {
  const notes: string[] = [];

  const cities: { key: string; radius: number; distance_unit: "kilometer" }[] = [];
  for (const c of a.cities) {
    const found = await findCity(c.name, token, country);
    if (!found) {
      notes.push(`No encontré la ciudad "${c.name}" en Meta.`);
      continue;
    }
    // Meta acepta radios de 17 a 80 km para ciudades.
    cities.push({ key: found.key, radius: Math.min(80, Math.max(17, c.radius_km)), distance_unit: "kilometer" });
  }
  const geo = cities.length ? { cities, location_types: ["home", "recent"] } : { countries: [country], location_types: ["home", "recent"] };

  const interests: { id: string; name: string }[] = [];
  for (const name of a.interests) {
    const found = await findInterest(name, token);
    if (found && !interests.some((i) => i.id === found.id)) interests.push(found);
    else if (!found) notes.push(`No encontré el interés "${name}".`);
  }

  // Desde v23 el flag de Advantage+ audience tiene que ir siempre explicito.
  // Con 1 (publico abierto, Meta lo amplia si rinde mejor): age_max fijo en
  // 65, age_min entre 18 y 25, y la edad pedida va como sugerencia (age_range).
  // Con intereses o genero se usa 0 (publico estricto).
  const advantage = interests.length === 0 && a.gender === "all";
  const targeting: Record<string, unknown> = { geo_locations: geo };
  if (advantage) {
    targeting.targeting_automation = { advantage_audience: 1 };
    targeting.age_min = Math.min(25, Math.max(18, a.age_min));
    targeting.age_max = 65;
    if (a.age_min > 18 || a.age_max < 65) targeting.age_range = [a.age_min, a.age_max];
  } else {
    targeting.targeting_automation = { advantage_audience: 0 };
    targeting.age_min = a.age_min;
    targeting.age_max = a.age_max;
    if (a.gender === "men") targeting.genders = [1];
    if (a.gender === "women") targeting.genders = [2];
    if (interests.length) targeting.flexible_spec = [{ interests }];
  }
  return { targeting, notes };
}

// ---------------------------------------------------------------------------
// Creativos

function callToAction(c: AdCampaignRow): Record<string, unknown> | undefined {
  if (c.objective === "whatsapp") return { type: "WHATSAPP_MESSAGE", value: { link: "https://api.whatsapp.com/send", app_destination: "WHATSAPP" } };
  if (c.objective === "traffic") return { type: "LEARN_MORE", value: { link: c.spec.link_url } };
  return undefined;
}

/** Sube un video de la Biblioteca a la cuenta publicitaria y espera a que Meta lo procese. */
async function uploadLibraryVideo(c: AdCampaignRow, ad: AdRow, setup: AdSetup): Promise<string> {
  if (ad.meta_video_id) return ad.meta_video_id;
  const file = await queryOne<{ storage_key: string; filename: string; content_type: string }>(
    "select storage_key, filename, content_type from content_files where id = $1 and client_id = $2 and status = 'ready'",
    [ad.source_ref, c.client_id]
  );
  if (!file) throw new Error("El video ya no está en la Biblioteca.");
  // Meta baja el archivo desde una URL firmada (vale 6 horas): no pasa por el server.
  const url = await getSignedInlineUrl(file.storage_key, file.filename, file.content_type, 6 * 3600);
  const res = await metaPost<{ id: string }>(`act_${setup.adAccount.id}/advideos`, setup.token, { file_url: url, name: file.filename });
  await query("update ad_campaign_ads set meta_video_id = $2 where id = $1", [ad.id, res.id]);
  ad.meta_video_id = res.id;
  return res.id;
}

export async function waitForVideo(videoId: string, token: string, maxWaitMs = 10 * 60_000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < maxWaitMs) {
    const v = await metaGet<{ status?: { video_status?: string; processing_progress?: number } }>(videoId, token, { fields: "status" });
    const s = v.status?.video_status;
    if (s === "ready") return;
    if (s === "error") throw new Error("Meta no pudo procesar el video. Probá con un MP4 (H.264) de menos de 4 GB.");
    await new Promise((r) => setTimeout(r, 10_000));
  }
  throw new Error("Meta está tardando en procesar el video. Tocá Reintentar en unos minutos.");
}

/**
 * Miniatura del video para el anuncio (Meta la pide). Se toma la que genero
 * Meta y se sube a la cuenta como imagen (image_hash): la documentacion
 * pide no usar URLs del CDN de Facebook en image_url.
 */
export async function videoThumbnailHash(videoId: string, adAccountId: string, token: string): Promise<string | null> {
  const res = await metaGet<{ data: { uri: string; is_preferred?: boolean }[] }>(`${videoId}/thumbnails`, token).catch(() => ({ data: [] }));
  const uri = (res.data.find((t) => t.is_preferred) ?? res.data[0])?.uri;
  if (!uri) return null;
  try {
    const img = await fetch(uri);
    if (!img.ok) return null;
    const bytes = Buffer.from(await img.arrayBuffer()).toString("base64");
    const up = await metaPost<{ images?: Record<string, { hash: string }> }>(`act_${adAccountId}/adimages`, token, { bytes });
    return Object.values(up.images ?? {})[0]?.hash ?? null;
  } catch (err) {
    log.warn("ads: thumbnail upload failed", { videoId, err: metaErrorText(err) });
    return null;
  }
}

async function createCreative(c: AdCampaignRow, ad: AdRow, setup: AdSetup): Promise<string> {
  if (ad.meta_creative_id) return ad.meta_creative_id;
  const page = setup.page!;
  const cta = callToAction(c);
  const name = `${c.name} · ${ad.position + 1}`;
  let params: Record<string, unknown>;

  if (ad.source === "instagram_post") {
    if (!setup.instagram) throw new Error("Falta elegir la cuenta de Instagram del cliente.");
    params = {
      name,
      object_id: page.id,
      instagram_user_id: setup.instagram.id,
      source_instagram_media_id: ad.source_ref,
      ...(cta ? { call_to_action: cta } : {}),
    };
  } else if (ad.source === "facebook_post") {
    params = { name, object_story_id: ad.source_ref, ...(cta ? { call_to_action: cta } : {}) };
  } else {
    const videoId = await uploadLibraryVideo(c, ad, setup);
    await progress(c.id, "Procesando el video en Meta");
    await waitForVideo(videoId, setup.token);
    const thumbHash = await videoThumbnailHash(videoId, setup.adAccount.id, setup.token);
    if (!thumbHash) throw new Error("No se pudo sacar la miniatura del video. Tocá Reintentar en unos minutos.");
    params = {
      name,
      object_story_spec: {
        page_id: page.id,
        ...(setup.instagram ? { instagram_user_id: setup.instagram.id } : {}),
        video_data: {
          video_id: videoId,
          image_hash: thumbHash,
          message: ad.primary_text ?? "",
          title: ad.headline ?? undefined,
          ...(cta ? { call_to_action: cta } : {}),
        },
      },
    };
  }
  if (c.objective === "whatsapp" && c.spec.whatsapp_greeting) {
    // Mensaje que aparece escrito al abrir el chat.
    params.page_welcome_message = JSON.stringify({
      type: "VISUAL_EDITOR",
      version: 2,
      landing_screen_type: "welcome_message",
      media_type: "text",
      text_format: { customer_action_type: "autofill_message", message: { autofill_message: { content: c.spec.whatsapp_greeting } } },
    });
  }

  let res: { id: string };
  try {
    res = await metaPost<{ id: string }>(`act_${setup.adAccount.id}/adcreatives`, setup.token, params);
  } catch (err) {
    // El formato del saludo prellenado de WhatsApp no esta bien documentado:
    // si Meta lo rechaza, se crea el anuncio sin el y queda anotado.
    if (!params.page_welcome_message || isTransientMetaError(err)) throw err;
    delete params.page_welcome_message;
    res = await metaPost<{ id: string }>(`act_${setup.adAccount.id}/adcreatives`, setup.token, params);
    await logEvent(c.id, "note", "Meta no aceptó el mensaje prellenado de WhatsApp; el anuncio abre el chat sin texto escrito.");
  }
  await query("update ad_campaign_ads set meta_creative_id = $2 where id = $1", [ad.id, res.id]);
  ad.meta_creative_id = res.id;
  return res.id;
}

// ---------------------------------------------------------------------------

function endTime(endDate: string | null): string | undefined {
  if (!endDate) return undefined;
  // Fin del dia en Argentina (UTC-3).
  return `${endDate}T23:59:00-0300`;
}

/** Job: crea (o continua creando) la campaña en Meta. Nunca la activa. */
export async function buildInMeta(id: string): Promise<void> {
  const c = await getAdCampaign(id);
  if (!c || c.status !== "creating") return;
  const loaded = await loadAdSetup(c.client_id);
  if ("error" in loaded) return fail(c, "Preparando", new Error(loaded.error));
  const setup = loaded.setup;
  if (!setup.page) return fail(c, "Preparando", new Error("Falta elegir la página de Facebook del cliente."));
  const cfg = OBJECTIVE_CONFIG[c.objective];
  const act = `act_${setup.adAccount.id}`;

  try {
    let campaignId = c.meta_campaign_id;
    if (!campaignId) {
      campaignId = await step(id, "Creando la campaña", async () => {
        const res = await metaPost<{ id: string }>(`${act}/campaigns`, setup.token, {
          name: c.name,
          objective: cfg.objective,
          status: "PAUSED",
          special_ad_categories: [],
          buying_type: "AUCTION",
          is_adset_budget_sharing_enabled: false,
        });
        return res.id;
      });
      await query("update ad_campaigns set meta_campaign_id = $2 where id = $1", [id, campaignId]);
      if (c.campaign_id) await query("update campaigns set meta_campaign_id = $2 where id = $1", [c.campaign_id, campaignId]);
      c.meta_campaign_id = campaignId;
    }

    let adsetId = c.meta_adset_id;
    if (!adsetId) {
      const { targeting, notes } = await step(id, "Armando el público", () => buildTargeting(c.spec, setup.token));
      adsetId = await step(id, "Creando el conjunto de anuncios", async () => {
        const res = await metaPost<{ id: string }>(`${act}/adsets`, setup.token, {
          name: `${c.name} · Público`,
          campaign_id: campaignId,
          daily_budget: toMinorUnits(c.daily_budget, c.currency),
          billing_event: cfg.billing_event,
          optimization_goal: cfg.optimization_goal,
          bid_strategy: "LOWEST_COST_WITHOUT_CAP",
          destination_type: cfg.destination_type,
          promoted_object: c.objective === "whatsapp" ? { page_id: setup.page!.id } : undefined,
          targeting,
          start_time: new Date().toISOString(),
          end_time: endTime(c.end_date),
          status: "ACTIVE",
        });
        return res.id;
      });
      await query("update ad_campaigns set meta_adset_id = $2 where id = $1", [id, adsetId]);
      if (notes.length) await logEvent(id, "note", notes.join(" "));
    }

    const ads = await getAds(id);
    let created = 0;
    const adErrors: string[] = [];
    for (const ad of ads) {
      if (ad.meta_ad_id) {
        created++;
        continue;
      }
      try {
        const creativeId = await step(id, `Preparando el anuncio ${ad.position + 1} de ${ads.length}`, () => createCreative(c, ad, setup));
        const res = await step(id, `Creando el anuncio ${ad.position + 1} de ${ads.length}`, () =>
          metaPost<{ id: string }>(`${act}/ads`, setup.token, {
            name: `${c.name} · ${ad.headline || `Anuncio ${ad.position + 1}`}`.slice(0, 200),
            adset_id: adsetId,
            creative: { creative_id: creativeId },
            status: "ACTIVE",
          })
        );
        await query("update ad_campaign_ads set meta_ad_id = $2, status = 'active' where id = $1", [ad.id, res.id]);
        created++;
      } catch (err) {
        // Un anuncio que falla no frena a los otros; si fallan todos, la campaña queda con error.
        if (err instanceof BuildStepError && isTransientMetaError(err.cause)) throw err;
        await query("update ad_campaign_ads set status = 'failed' where id = $1", [ad.id]);
        adErrors.push(err instanceof Error ? err.message : String(err));
        log.warn("ads build: ad failed", { id, adId: ad.id, err: err instanceof Error ? err.message : String(err) });
      }
    }
    if (created === 0) throw new BuildStepError("Creando los anuncios", new Error(adErrors[0] ?? "No se pudo crear ningún anuncio."));

    await query("update ad_campaigns set status = 'review', progress = null, last_error = null, updated_at = now() where id = $1", [id]);
    await logEvent(
      id,
      "built",
      `Creada en Meta, en pausa: ${created} anuncio${created === 1 ? "" : "s"} con ${formatMoney(c.daily_budget, c.currency)}/día. Activala cuando quieras.` +
        (adErrors.length ? `\n${adErrors.length} anuncio${adErrors.length === 1 ? "" : "s"} no se pudo crear: ${adErrors.join(" | ")}` : "")
    );
    if (c.created_by) {
      await notify(c.created_by, "ads", `Campaña lista para activar: ${c.name}`, "La IA la creó en Meta en pausa. Revisala y activala.", `/marketing/campanas/${id}`).catch(
        () => undefined
      );
    }
  } catch (err) {
    const stepName = err instanceof BuildStepError ? err.step : "Creando";
    await fail(c, stepName, err instanceof BuildStepError ? err.cause : err);
  }
}

async function fail(c: AdCampaignRow, stepName: string, err: unknown): Promise<void> {
  const message = metaErrorText(err);
  log.error("ads build failed", { id: c.id, step: stepName, err: message });
  await query("update ad_campaigns set status = 'failed', progress = $2, last_error = $3, updated_at = now() where id = $1", [c.id, stepName, message]);
  await logEvent(c.id, "error", `${stepName}: ${message}`);
}
