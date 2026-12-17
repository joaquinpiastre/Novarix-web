import "server-only";
import { query, queryOne } from "@/lib/db";
import { getSignedInlineUrl } from "@/lib/storage/s3";
import { fileKind } from "@/lib/library/files";
import { metaTokenFor, type AdAccountRow } from "@/lib/adplatforms/accounts";
import { applyAdChange } from "@/lib/adplatforms/changes";
import { metaRead, metaWrite } from "@/lib/adplatforms/meta";
import { buildAudienceTargeting, videoThumbnailHash, waitForVideo } from "./build";
import { toMinorUnits } from "./money";
import { setExternal, setProgress, type V2CampaignRow } from "./campaigns";
import { normalizeUrl, type MetaAdDraft, type MetaDraft, type MetaVariant } from "./draft";
import { logEvent } from "./manage";

// Crea en Meta la campaña del borrador: campaña (EN PAUSA, con presupuesto de
// campaña) -> un conjunto por público -> por cada anuncio, una variante de
// copy = un anuncio (test A/B). Cada ID se guarda apenas se crea: un
// reintento sigue desde donde quedó sin duplicar. Como la campaña queda en
// pausa, no gasta nada hasta que un admin la active.

interface ObjectiveSetup {
  objective: string;
  optimization_goal: string;
  billing_event: string;
  destination_type?: string;
  promoted_object?: Record<string, string>;
}

async function pixelOf(account: AdAccountRow, token: string): Promise<string | null> {
  const res = await metaRead<{ data: { id: string }[] }>(`act_${account.external_id}/adspixels`, token, { fields: "id,name", limit: "5" }).catch(() => ({ data: [] }));
  return res.data[0]?.id ?? null;
}

async function objectiveSetup(d: MetaDraft, account: AdAccountRow, token: string, pageId: string): Promise<ObjectiveSetup> {
  // Ventas o leads por WhatsApp = campaña de conversaciones (lo más común en negocios locales).
  if (d.destination.type === "whatsapp" || d.goal === "whatsapp") {
    return { objective: "OUTCOME_ENGAGEMENT", optimization_goal: "CONVERSATIONS", billing_event: "IMPRESSIONS", destination_type: "WHATSAPP", promoted_object: { page_id: pageId } };
  }
  if (d.goal === "traffic") {
    return { objective: "OUTCOME_TRAFFIC", optimization_goal: "LANDING_PAGE_VIEWS", billing_event: "IMPRESSIONS", destination_type: "WEBSITE" };
  }
  if (d.goal === "awareness") {
    return { objective: "OUTCOME_AWARENESS", optimization_goal: "REACH", billing_event: "IMPRESSIONS", promoted_object: { page_id: pageId } };
  }
  // Ventas / leads en la web: necesitan el píxel de Meta instalado.
  const pixel = await pixelOf(account, token);
  if (!pixel) {
    throw new Error(
      `La cuenta publicitaria no tiene un píxel de Meta, y sin píxel no se pueden optimizar ${d.goal === "sales" ? "ventas" : "leads"} en la web. Instalá el píxel o cambiá el destino a WhatsApp o el objetivo a Tráfico.`
    );
  }
  return {
    objective: d.goal === "sales" ? "OUTCOME_SALES" : "OUTCOME_LEADS",
    optimization_goal: "OFFSITE_CONVERSIONS",
    billing_event: "IMPRESSIONS",
    destination_type: "WEBSITE",
    promoted_object: { pixel_id: pixel, custom_event_type: d.goal === "sales" ? "PURCHASE" : "LEAD" },
  };
}

function startTime(date: string): string {
  const today = new Date().toISOString().slice(0, 10);
  return date > today ? `${date}T00:00:00-0300` : new Date().toISOString();
}

const endTime = (date: string | null) => (date ? `${date}T23:59:00-0300` : undefined);

/** Página del cliente para publicar los anuncios. */
async function pageOf(account: AdAccountRow): Promise<{ pageId: string; instagramId: string | null }> {
  if (account.meta_page_id) return { pageId: account.meta_page_id, instagramId: account.meta_instagram_id };
  const assets = await query<{ asset_type: string; external_id: string }>(
    "select asset_type::text as asset_type, external_id from meta_assets where client_id = $1 and active = true and asset_type in ('page', 'instagram')",
    [account.client_id]
  );
  const page = assets.find((a) => a.asset_type === "page");
  if (!page) throw new Error("Falta elegir la página de Facebook con la que se publican los anuncios (pestaña Pauta → cuenta de Meta).");
  return { pageId: page.external_id, instagramId: assets.find((a) => a.asset_type === "instagram")?.external_id ?? null };
}

interface UploadedCreative {
  kind: "image" | "video";
  imageHash: string | null;
  videoId: string | null;
  thumbHash: string | null;
}

/** Sube a Meta la imagen o el video de la Biblioteca (una sola vez por cuenta). */
async function uploadCreative(c: V2CampaignRow, account: AdAccountRow, token: string, fileId: string, actorId: string | null): Promise<UploadedCreative> {
  const prev = await queryOne<{ kind: "image" | "video"; image_hash: string | null; video_id: string | null; thumb_hash: string | null }>(
    "select kind, image_hash, video_id, thumb_hash from ad_creative_uploads where content_file_id = $1 and ad_account_id = $2",
    [fileId, account.id]
  );
  if (prev && (prev.image_hash || (prev.video_id && prev.thumb_hash))) {
    return { kind: prev.kind, imageHash: prev.image_hash, videoId: prev.video_id, thumbHash: prev.thumb_hash };
  }
  const file = await queryOne<{ storage_key: string; filename: string; content_type: string }>(
    "select storage_key, filename, content_type from content_files where id = $1 and client_id = $2 and status = 'ready'",
    [fileId, c.client_id]
  );
  if (!file) throw new Error("Un archivo asignado ya no está en la Biblioteca del cliente.");
  const kind = fileKind(file.content_type);
  if (kind !== "image" && kind !== "video") throw new Error(`"${file.filename}" no es una imagen ni un video.`);
  const url = await getSignedInlineUrl(file.storage_key, file.filename, file.content_type, 6 * 3600);
  const act = `act_${account.external_id}`;

  if (kind === "image") {
    await setProgress(c.id, `Subiendo la imagen "${file.filename}"`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`No se pudo leer "${file.filename}" de la Biblioteca.`);
    const bytes = Buffer.from(await res.arrayBuffer()).toString("base64");
    const up = await applyAdChange(
      { actorId, account, action: "upload_image", entityType: "image", entityId: fileId, entityName: file.filename, source: "build" },
      () => metaWrite<{ images?: Record<string, { hash: string }> }>(`${act}/adimages`, token, { bytes })
    );
    const hash = Object.values(up.images ?? {})[0]?.hash;
    if (!hash) throw new Error(`Meta no devolvió la imagen "${file.filename}".`);
    await query(
      `insert into ad_creative_uploads (content_file_id, ad_account_id, kind, image_hash) values ($1,$2,'image',$3)
       on conflict (content_file_id, ad_account_id) do update set kind = 'image', image_hash = excluded.image_hash`,
      [fileId, account.id, hash]
    );
    return { kind: "image", imageHash: hash, videoId: null, thumbHash: null };
  }

  let videoId = prev?.video_id ?? null;
  if (!videoId) {
    await setProgress(c.id, `Subiendo el video "${file.filename}"`);
    // Meta baja el archivo desde una URL firmada: no pasa por el servidor.
    const res = await applyAdChange(
      { actorId, account, action: "upload_video", entityType: "video", entityId: fileId, entityName: file.filename, source: "build" },
      () => metaWrite<{ id: string }>(`${act}/advideos`, token, { file_url: url, name: file.filename })
    );
    videoId = res.id;
    await query(
      `insert into ad_creative_uploads (content_file_id, ad_account_id, kind, video_id) values ($1,$2,'video',$3)
       on conflict (content_file_id, ad_account_id) do update set kind = 'video', video_id = excluded.video_id`,
      [fileId, account.id, videoId]
    );
  }
  await setProgress(c.id, `Procesando el video "${file.filename}" en Meta`);
  await waitForVideo(videoId, token);
  const thumb = await videoThumbnailHash(videoId, account.external_id, token);
  if (!thumb) throw new Error("No se pudo sacar la miniatura del video. Tocá Reintentar en unos minutos.");
  await query("update ad_creative_uploads set thumb_hash = $3 where content_file_id = $1 and ad_account_id = $2", [fileId, account.id, thumb]);
  return { kind: "video", imageHash: null, videoId, thumbHash: thumb };
}

function linkFor(d: MetaDraft, pageId: string): string {
  if (d.destination.type === "whatsapp" || d.goal === "whatsapp") return "https://api.whatsapp.com/send";
  return normalizeUrl(d.destination.url) || `https://www.facebook.com/${pageId}`;
}

function ctaFor(d: MetaDraft, v: MetaVariant, link: string): Record<string, unknown> {
  if (d.destination.type === "whatsapp" || d.goal === "whatsapp") {
    return { type: "WHATSAPP_MESSAGE", value: { app_destination: "WHATSAPP", link: "https://api.whatsapp.com/send" } };
  }
  return { type: v.cta === "WHATSAPP_MESSAGE" ? "LEARN_MORE" : v.cta, value: { link } };
}

function creativeParams(d: MetaDraft, ad: MetaAdDraft, v: MetaVariant, up: UploadedCreative, page: { pageId: string; instagramId: string | null }, name: string) {
  const link = linkFor(d, page.pageId);
  const cta = ctaFor(d, v, link);
  const story: Record<string, unknown> = { page_id: page.pageId, ...(page.instagramId ? { instagram_user_id: page.instagramId } : {}) };
  if (up.kind === "image") {
    story.link_data = {
      link,
      message: v.primary_text,
      name: v.headline,
      ...(v.description ? { description: v.description } : {}),
      image_hash: up.imageHash,
      call_to_action: cta,
    };
  } else {
    story.video_data = {
      video_id: up.videoId,
      image_hash: up.thumbHash,
      message: v.primary_text,
      title: v.headline,
      ...(v.description ? { link_description: v.description } : {}),
      call_to_action: cta,
    };
  }
  return { name: `${name} · ${ad.name}`.slice(0, 100), object_story_spec: story };
}

export async function buildMetaCampaign(c: V2CampaignRow, account: AdAccountRow, actorId: string | null): Promise<{ ads: number; notes: string[] }> {
  const d = c.draft as MetaDraft;
  const token = await metaTokenFor(account);
  const page = await pageOf(account);
  const act = `act_${account.external_id}`;
  const currency = account.currency ?? c.currency;
  const setup = await objectiveSetup(d, account, token, page.pageId);
  const ext = { ...c.external };
  const notes: string[] = [];

  // 1) Campaña en pausa, con presupuesto de campaña (Meta lo reparte entre los públicos).
  if (!ext.campaign_id) {
    await setProgress(c.id, "Creando la campaña");
    const budget = d.budget.mode === "daily" ? { daily_budget: toMinorUnits(d.budget.amount, currency) } : { lifetime_budget: toMinorUnits(d.budget.amount, currency) };
    const res = await applyAdChange(
      { actorId, account, action: "create_campaign", entityType: "campaign", entityId: "nueva", entityName: d.name, after: { status: "PAUSED", ...budget, objective: setup.objective }, source: "build" },
      () =>
        metaWrite<{ id: string }>(`${act}/campaigns`, token, {
          name: d.name,
          objective: setup.objective,
          status: "PAUSED",
          special_ad_categories: [],
          buying_type: "AUCTION",
          bid_strategy: "LOWEST_COST_WITHOUT_CAP",
          ...budget,
        })
    );
    ext.campaign_id = res.id;
    await setExternal(c.id, "campaign_id", res.id);
  }

  // 2) Un conjunto de anuncios por público.
  for (const s of d.adsets) {
    const k = `adset:${s.key}`;
    if (ext[k]) continue;
    await setProgress(c.id, `Armando el público "${s.name}"`);
    const { targeting, notes: tNotes } = await buildAudienceTargeting(
      { cities: s.locations, age_min: s.age_min, age_max: s.age_max, gender: s.gender, interests: s.interests },
      token
    );
    notes.push(...tNotes.map((n) => `${s.name}: ${n}`));
    const res = await applyAdChange(
      { actorId, account, action: "create_adset", entityType: "adset", entityId: "nuevo", entityName: s.name, after: { campaign_id: ext.campaign_id }, source: "build" },
      () =>
        metaWrite<{ id: string }>(`${act}/adsets`, token, {
          name: `${d.name} · ${s.name}`.slice(0, 200),
          campaign_id: ext.campaign_id,
          billing_event: setup.billing_event,
          optimization_goal: setup.optimization_goal,
          destination_type: setup.destination_type,
          promoted_object: setup.promoted_object,
          targeting,
          start_time: startTime(d.start_date),
          end_time: endTime(d.end_date),
          status: "ACTIVE",
        })
    );
    ext[k] = res.id;
    await setExternal(c.id, k, res.id);
  }

  // 3) Anuncios: cada variante de copy es un anuncio (A/B).
  let created = 0;
  for (const s of d.adsets) {
    for (const ad of s.ads) {
      if (!ad.creative_file_id) throw new Error(`"${ad.name}": falta asignarle una imagen o video.`);
      const up = await uploadCreative(c, account, token, ad.creative_file_id, actorId);
      for (const [i, v] of ad.variants.entries()) {
        const vk = `${s.key}/${ad.key}/${i}`;
        if (ext[`ad:${vk}`]) {
          created++;
          continue;
        }
        let creativeId = ext[`creative:${vk}`];
        if (!creativeId) {
          await setProgress(c.id, `Preparando "${ad.name}" (variante ${i + 1})`);
          const res = await applyAdChange(
            { actorId, account, action: "create_creative", entityType: "creative", entityId: "nuevo", entityName: `${ad.name} · ${String.fromCharCode(65 + i)}`, source: "build" },
            () => metaWrite<{ id: string }>(`${act}/adcreatives`, token, creativeParams(d, ad, v, up, page, `${d.name} · ${String.fromCharCode(65 + i)}`))
          );
          creativeId = res.id;
          await setExternal(c.id, `creative:${vk}`, creativeId);
        }
        await setProgress(c.id, `Creando "${ad.name}" (variante ${i + 1})`);
        const adName = `${ad.name} · ${String.fromCharCode(65 + i)}`;
        const res = await applyAdChange(
          { actorId, account, action: "create_ad", entityType: "ad", entityId: "nuevo", entityName: adName, after: { adset_id: ext[`adset:${s.key}`] }, source: "build" },
          () =>
            metaWrite<{ id: string }>(`${act}/ads`, token, {
              name: `${d.name} · ${adName}`.slice(0, 200),
              adset_id: ext[`adset:${s.key}`],
              creative: { creative_id: creativeId },
              status: "ACTIVE",
            })
        );
        await setExternal(c.id, `ad:${vk}`, res.id);
        created++;
      }
    }
  }
  if (notes.length) await logEvent(c.id, "note", notes.join(" "));
  return { ads: created, notes };
}
