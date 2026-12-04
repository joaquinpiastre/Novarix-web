import { z } from "zod";

// Campañas de Meta Ads armadas por la IA. Sin imports de servidor: la
// pantalla usa estos tipos y textos tambien.

export const AD_OBJECTIVES = ["whatsapp", "video_views", "traffic"] as const;
export type AdObjective = (typeof AD_OBJECTIVES)[number];

export const AD_OBJECTIVE_LABELS: Record<AdObjective, string> = {
  whatsapp: "Mensajes a WhatsApp",
  video_views: "Reproducciones e interacción",
  traffic: "Tráfico a la web",
};

/** Como se mide el resultado de cada objetivo (para mostrar y para el piloto automatico). */
export const AD_RESULT_LABELS: Record<AdObjective, { one: string; many: string }> = {
  whatsapp: { one: "conversación", many: "conversaciones" },
  video_views: { one: "reproducción (ThruPlay)", many: "reproducciones (ThruPlay)" },
  traffic: { one: "visita", many: "visitas" },
};

export const AD_SOURCES = ["instagram_post", "facebook_post", "library_video"] as const;
export type AdSource = (typeof AD_SOURCES)[number];

export const AD_SOURCE_LABELS: Record<AdSource, string> = {
  instagram_post: "Publicación de Instagram",
  facebook_post: "Publicación de Facebook",
  library_video: "Video de la Biblioteca",
};

export type AdCampaignStatus = "creating" | "review" | "active" | "paused" | "ended" | "failed";

export const AD_STATUS_LABELS: Record<AdCampaignStatus, string> = {
  creating: "Creándose en Meta",
  review: "Lista para activar",
  active: "Activa",
  paused: "Pausada",
  ended: "Terminada",
  failed: "Con error",
};

export const AD_STATUS_TONE: Record<AdCampaignStatus, "neutral" | "success" | "warning" | "danger" | "accent"> = {
  creating: "accent",
  review: "warning",
  active: "success",
  paused: "neutral",
  ended: "neutral",
  failed: "danger",
};

/** Resumen de resultados que se guarda en ad_campaigns.stats y ad_campaign_ads.stats. */
export interface CampaignStats {
  spend: number;
  results: number;
  cost_per_result: number | null;
  impressions: number;
  reach: number;
  clicks: number;
  ctr: number | null;
  frequency: number | null;
  /** Ultimos 3 dias, para que el piloto automatico vea la tendencia. */
  recent?: { spend: number; results: number };
  /** Estado de entrega en Meta (ACTIVE, PAUSED, IN_PROCESS, WITH_ISSUES, DISAPPROVED...). */
  effective_status?: string;
  review_feedback?: string | null;
}

// ---------------------------------------------------------------------------
// Lo que devuelve la IA. La salida estructurada no admite min/max: los rangos
// se validan y corrigen despues en normalizeProposal().

export const proposalOptionSchema = z.object({
  name: z.string().describe("Nombre corto de la campaña, ej: 'WhatsApp · Promo hot sale · Mendoza'."),
  objective: z.string().describe(`Uno de: ${AD_OBJECTIVES.join(", ")}`),
  why: z.string().describe("Por qué esta campaña, en 2-3 oraciones concretas basadas en los datos del cliente."),
  audience: z.object({
    description: z.string().describe("A quién apunta, en una línea."),
    cities: z
      .array(z.object({ name: z.string().describe("Nombre de la ciudad, ej: 'Mendoza'."), radius_km: z.number() }))
      .describe("Ciudades con radio en km (10 a 80). Vacío = todo el país."),
    age_min: z.number(),
    age_max: z.number(),
    gender: z.string().describe("all, men o women"),
    interests: z.array(z.string()).describe("Intereses de Meta en español (0 a 6). Vacío = público abierto (Advantage+)."),
  }),
  daily_budget: z.number().describe("Presupuesto diario en la moneda de la cuenta publicitaria."),
  duration_days: z.number().describe("Duración en días (3 a 60)."),
  ads: z
    .array(
      z.object({
        source: z.string().describe(`Uno de: ${AD_SOURCES.join(", ")}`),
        source_ref: z.string().describe("El id exacto de la pieza, copiado de la lista de piezas disponibles."),
        primary_text: z.string().describe("Texto principal del anuncio (lo que va arriba del video). Para publicaciones existentes se usa el texto original y esto queda como referencia."),
        headline: z.string().describe("Título corto (hasta 40 caracteres)."),
      })
    )
    .describe("1 a 3 anuncios. Varios = variantes para que el piloto automático se quede con el mejor."),
  link_url: z.string().describe("Solo para tráfico: la URL de destino. Vacío en los otros objetivos."),
  whatsapp_greeting: z.string().describe("Solo para WhatsApp: mensaje que le aparece escrito a la persona al abrir el chat. Vacío en los otros objetivos."),
  expected_results: z.string().describe("Qué resultado esperar con ese presupuesto (rango aproximado y cómo lo estimaste)."),
  kpi: z.string().describe("El número a mirar y la meta, ej: 'costo por conversación debajo de $900'."),
});

export const proposalSchema = z.object({
  summary: z.string().describe("Lectura de la situación en 2-4 oraciones: qué conviene pautar ahora y por qué."),
  options: z.array(proposalOptionSchema).describe("2 o 3 opciones distintas entre sí."),
});

export type RawProposal = z.infer<typeof proposalSchema>;

export interface ProposalAd {
  source: AdSource;
  source_ref: string;
  primary_text: string;
  headline: string;
  /** Para mostrar: miniatura y texto de la pieza (se completa del lado del server). */
  label?: string;
  thumbnail_url?: string | null;
  permalink?: string | null;
}

export interface ProposalOption {
  name: string;
  objective: AdObjective;
  why: string;
  audience: {
    description: string;
    cities: { name: string; radius_km: number }[];
    age_min: number;
    age_max: number;
    gender: "all" | "men" | "women";
    interests: string[];
  };
  daily_budget: number;
  duration_days: number;
  ads: ProposalAd[];
  link_url: string;
  whatsapp_greeting: string;
  expected_results: string;
  kpi: string;
}

export interface Proposal {
  summary: string;
  currency: string;
  options: ProposalOption[];
}

export interface AvailableCreative {
  source: AdSource;
  ref: string;
  label: string;
  isVideo: boolean;
  thumbnail_url: string | null;
  permalink: string | null;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(n) ? n : min)));

function normalizeUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withProto);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

/**
 * Valida y acomoda lo que devolvio la IA: objetivos conocidos, rangos de
 * edad/presupuesto/duracion, y solo piezas que existen (las inventadas se
 * descartan). Una opcion sin ninguna pieza valida se descarta.
 */
export function normalizeProposal(
  raw: RawProposal,
  ctx: { creatives: AvailableCreative[]; currency: string; minDailyBudget: number; allowedObjectives: AdObjective[]; websiteUrl?: string | null }
): Proposal {
  const byKey = new Map(ctx.creatives.map((c) => [`${c.source}:${c.ref}`, c]));
  const options: ProposalOption[] = [];

  for (const o of raw.options.slice(0, 3)) {
    const objective = (AD_OBJECTIVES as readonly string[]).includes(o.objective) ? (o.objective as AdObjective) : null;
    if (!objective || !ctx.allowedObjectives.includes(objective)) continue;

    const ads: ProposalAd[] = [];
    for (const a of o.ads.slice(0, 3)) {
      const c = byKey.get(`${a.source}:${a.source_ref}`);
      if (!c) continue;
      if (objective === "video_views" && !c.isVideo) continue;
      ads.push({
        source: c.source,
        source_ref: c.ref,
        primary_text: a.primary_text.trim().slice(0, 2000),
        headline: a.headline.trim().slice(0, 60),
        label: c.label,
        thumbnail_url: c.thumbnail_url,
        permalink: c.permalink,
      });
    }
    if (!ads.length) continue;

    const ageMin = clamp(o.audience.age_min, 18, 65);
    const ageMax = clamp(o.audience.age_max, ageMin, 65);
    const gender = o.audience.gender === "men" || o.audience.gender === "women" ? o.audience.gender : "all";
    const linkUrl = objective === "traffic" ? normalizeUrl(o.link_url) || normalizeUrl(ctx.websiteUrl ?? "") : "";
    if (objective === "traffic" && !linkUrl) continue;

    options.push({
      name: o.name.trim().slice(0, 120) || "Campaña",
      objective,
      why: o.why.trim(),
      audience: {
        description: o.audience.description.trim(),
        cities: o.audience.cities
          .filter((c) => c.name.trim())
          .slice(0, 5)
          .map((c) => ({ name: c.name.trim(), radius_km: clamp(c.radius_km, 10, 80) })),
        age_min: ageMin,
        age_max: ageMax,
        gender,
        interests: o.audience.interests.map((i) => i.trim()).filter(Boolean).slice(0, 6),
      },
      daily_budget: Math.max(ctx.minDailyBudget, Math.round(o.daily_budget)),
      duration_days: clamp(o.duration_days, 3, 60),
      ads,
      link_url: linkUrl,
      whatsapp_greeting: objective === "whatsapp" ? o.whatsapp_greeting.trim().slice(0, 300) : "",
      expected_results: o.expected_results.trim(),
      kpi: o.kpi.trim(),
    });
  }

  return { summary: raw.summary.trim(), currency: ctx.currency, options };
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("es-AR", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString("es-AR")}`;
  }
}
