import "server-only";
import { query, queryOne } from "@/lib/db";
import { decrypt } from "@/lib/crypto/encryption";
import { log } from "@/lib/log";
import { metaGet, MetaApiError } from "@/lib/meta/client";
import type { AdObjective, AvailableCreative } from "./schema";
import { currencyOffset } from "./money";

// Lo que hace falta para pautar por un cliente: el token de su conexion de
// Meta, la cuenta publicitaria, la pagina y el Instagram que se eligieron en
// la pestaña Metricas, y si el token tiene permiso para crear anuncios.

export interface AdSetup {
  clientId: string;
  connectionId: string;
  token: string;
  adAccount: { assetId: string; id: string; name: string; currency: string; status: number; timezone: string | null };
  page: { id: string; name: string } | null;
  instagram: { id: string; username: string } | null;
  /** El token tiene ads_management (si no, hay que reconectar Facebook). */
  canManageAds: boolean;
  /** Presupuesto diario minimo que acepta la cuenta (en su moneda, unidades enteras). */
  minDailyBudget: number;
  websiteUrl: string | null;
  whatsappPhone: string | null;
}

export type SetupResult = { setup: AdSetup } | { error: string; reconnect?: boolean };

/** account_status de Meta: 1 activa, 2 deshabilitada, 3 deuda, 7/9 revision o gracia, 101 cerrada. */
const ACCOUNT_STATUS_ERRORS: Record<number, string> = {
  2: "La cuenta publicitaria está deshabilitada por Meta.",
  3: "La cuenta publicitaria tiene un pago pendiente. Regularizalo en el Administrador de anuncios.",
  7: "La cuenta publicitaria está en revisión de Meta.",
  8: "La cuenta publicitaria tiene un pago pendiente de liquidar.",
  100: "La cuenta publicitaria está pendiente de cierre.",
  101: "La cuenta publicitaria está cerrada.",
};

/**
 * Presupuesto diario minimo por moneda. Meta lo informa por cuenta en
 * min_daily_budget (centavos); si no viene, se usa un piso conservador.
 */
const FALLBACK_MIN_DAILY: Record<string, number> = { ARS: 1000, USD: 1, EUR: 1, BRL: 5, CLP: 1000, UYU: 50, MXN: 20, COP: 5000 };

export async function loadAdSetup(clientId: string): Promise<SetupResult> {
  const conn = await queryOne<{ id: string; access_token: string; status: string }>(
    "select id, access_token, status::text as status from meta_connections where client_id = $1 order by created_at desc limit 1",
    [clientId]
  );
  if (!conn) return { error: "Este cliente no tiene Facebook conectado. Conectalo en la pestaña Métricas del cliente.", reconnect: true };

  const assets = await query<{ id: string; asset_type: string; external_id: string; name: string | null }>(
    "select id, asset_type::text as asset_type, external_id, name from meta_assets where connection_id = $1 and active = true order by created_at",
    [conn.id]
  );
  const adAsset = assets.find((a) => a.asset_type === "ad_account");
  if (!adAsset) return { error: "Falta elegir la cuenta publicitaria del cliente en la pestaña Métricas (Elegir cuentas)." };
  const pageAsset = assets.find((a) => a.asset_type === "page") ?? null;
  const igAsset = assets.find((a) => a.asset_type === "instagram") ?? null;

  const token = decrypt(conn.access_token);
  let account: { name?: string; currency?: string; account_status?: number; timezone_name?: string; min_daily_budget?: number };
  let canManageAds = false;
  try {
    const [acc, perms] = await Promise.all([
      metaGet<typeof account>(`act_${adAsset.external_id}`, token, { fields: "name,currency,account_status,timezone_name,min_daily_budget" }).catch(() =>
        metaGet<typeof account>(`act_${adAsset.external_id}`, token, { fields: "name,currency,account_status,timezone_name" })
      ),
      metaGet<{ data: { permission: string; status: string }[] }>("me/permissions", token),
    ]);
    account = acc;
    canManageAds = perms.data.some((p) => p.permission === "ads_management" && p.status === "granted");
  } catch (err) {
    log.warn("ads setup: meta read failed", { clientId, err: err instanceof MetaApiError ? err.message : String(err) });
    if (err instanceof MetaApiError && err.code === 190) {
      return { error: "La conexión con Facebook venció. Reconectá Facebook en la pestaña Métricas del cliente.", reconnect: true };
    }
    return { error: "No se pudo leer la cuenta publicitaria en Meta. Probá de nuevo o reconectá Facebook." };
  }

  const status = account.account_status ?? 1;
  if (ACCOUNT_STATUS_ERRORS[status]) return { error: ACCOUNT_STATUS_ERRORS[status] };

  const currency = (account.currency ?? "ARS").toUpperCase();
  const minFromMeta = account.min_daily_budget ? Math.ceil(Number(account.min_daily_budget) / currencyOffset(currency)) : 0;
  const client = await queryOne<{ website: string | null; primary_contact_phone: string | null; social_links: Record<string, string> | null }>(
    "select website, primary_contact_phone, social_links from clients where id = $1",
    [clientId]
  );

  return {
    setup: {
      clientId,
      connectionId: conn.id,
      token,
      adAccount: {
        assetId: adAsset.id,
        id: adAsset.external_id,
        name: account.name ?? adAsset.name ?? adAsset.external_id,
        currency,
        status,
        timezone: account.timezone_name ?? null,
      },
      page: pageAsset ? { id: pageAsset.external_id, name: pageAsset.name ?? "Página" } : null,
      instagram: igAsset ? { id: igAsset.external_id, username: (igAsset.name ?? "").replace(/^@/, "") } : null,
      canManageAds,
      minDailyBudget: Math.max(minFromMeta, FALLBACK_MIN_DAILY[currency] ?? 1),
      websiteUrl: client?.website ?? null,
      whatsappPhone: client?.social_links?.whatsapp ?? client?.primary_contact_phone ?? null,
    },
  };
}

/** Objetivos posibles segun lo que tiene conectado el cliente. */
export function allowedObjectives(setup: AdSetup): { objective: AdObjective; available: boolean; reason?: string }[] {
  return [
    {
      objective: "whatsapp",
      available: Boolean(setup.page),
      reason: setup.page ? undefined : "Falta elegir la página de Facebook del cliente (con WhatsApp vinculado).",
    },
    {
      objective: "video_views",
      available: Boolean(setup.page),
      reason: setup.page ? undefined : "Falta elegir la página de Facebook del cliente.",
    },
    {
      objective: "traffic",
      available: Boolean(setup.page),
      reason: setup.page ? undefined : "Falta elegir la página de Facebook del cliente.",
    },
  ];
}

interface PagePost {
  id: string;
  message?: string;
  created_time?: string;
  full_picture?: string;
  permalink_url?: string;
  attachments?: { data?: { media_type?: string; type?: string }[] };
}

/** Piezas que se pueden promocionar: posts/reels de Instagram, posts de la pagina y videos de la Biblioteca. */
export async function listCreatives(setup: AdSetup): Promise<AvailableCreative[]> {
  const creatives: AvailableCreative[] = [];

  if (setup.instagram) {
    const ig = await query<{
      external_post_id: string;
      caption: string | null;
      media_type: string | null;
      media_product_type: string | null;
      thumbnail_url: string | null;
      permalink: string | null;
      posted_at: string | null;
      views: number | null;
      total_interactions: number | null;
    }>(
      `select p.external_post_id, p.caption, p.media_type, p.media_product_type, p.thumbnail_url, p.permalink, p.posted_at,
              p.views::float8 as views, p.total_interactions::float8 as total_interactions
       from social_posts p join meta_assets a on a.id = p.asset_id
       where a.client_id = $1 and a.asset_type = 'instagram' and a.external_id = $2
       order by p.posted_at desc nulls last limit 40`,
      [setup.clientId, setup.instagram.id]
    );
    for (const p of ig) {
      const isVideo = p.media_type === "VIDEO" || p.media_product_type === "REELS";
      const kind = p.media_product_type === "REELS" ? "Reel" : p.media_type === "CAROUSEL_ALBUM" ? "Carrusel" : isVideo ? "Video" : "Foto";
      const stats = [p.views != null ? `${Math.round(p.views)} vistas` : null, p.total_interactions != null ? `${Math.round(p.total_interactions)} interacciones` : null]
        .filter(Boolean)
        .join(", ");
      creatives.push({
        source: "instagram_post",
        ref: p.external_post_id,
        label: `${kind} de Instagram${p.posted_at ? ` del ${p.posted_at.slice(0, 10)}` : ""}${stats ? ` (${stats})` : ""}: ${(p.caption ?? "sin texto").replace(/\s+/g, " ").slice(0, 140)}`,
        isVideo,
        thumbnail_url: p.thumbnail_url,
        permalink: p.permalink,
      });
    }
  }

  if (setup.page) {
    try {
      const page = await metaGet<{ access_token?: string }>(setup.page.id, setup.token, { fields: "access_token" });
      const posts = await metaGet<{ data: PagePost[] }>(`${setup.page.id}/posts`, page.access_token ?? setup.token, {
        fields: "id,message,created_time,full_picture,permalink_url,attachments{media_type,type}",
        limit: "25",
      });
      for (const p of posts.data ?? []) {
        const media = p.attachments?.data?.[0];
        const isVideo = media?.media_type === "video" || /video/.test(media?.type ?? "");
        creatives.push({
          source: "facebook_post",
          ref: p.id,
          label: `${isVideo ? "Video" : "Publicación"} de Facebook${p.created_time ? ` del ${p.created_time.slice(0, 10)}` : ""}: ${(p.message ?? "sin texto").replace(/\s+/g, " ").slice(0, 140)}`,
          isVideo,
          thumbnail_url: p.full_picture ?? null,
          permalink: p.permalink_url ?? null,
        });
      }
    } catch (err) {
      log.warn("ads: page posts read failed", { clientId: setup.clientId, err: err instanceof MetaApiError ? err.message : String(err) });
    }
  }

  const videos = await query<{ id: string; filename: string; folder: string; notes: string | null; created_at: string }>(
    `select id, filename, folder, notes, created_at::text from content_files
     where client_id = $1 and status = 'ready' and content_type like 'video/%'
     order by created_at desc limit 30`,
    [setup.clientId]
  );
  for (const v of videos) {
    creatives.push({
      source: "library_video",
      ref: v.id,
      label: `Video de la Biblioteca "${v.filename}"${v.folder ? ` (carpeta ${v.folder})` : ""}${v.notes ? `: ${v.notes.slice(0, 120)}` : ""}`,
      isVideo: true,
      thumbnail_url: null,
      permalink: null,
    });
  }

  return creatives;
}
