import { z } from "zod";

// Borrador editable de una campaña nueva (Meta o Google). Lo arma la IA, el
// equipo lo revisa y edita, y recién ahí se crea en la plataforma EN PAUSA.
// Sin imports de servidor: el editor del navegador usa los mismos esquemas y
// límites. Los largos se validan acá, nunca se confía en lo que devuelve la IA.

export const GOALS = ["sales", "whatsapp", "traffic", "leads", "awareness"] as const;
export type Goal = (typeof GOALS)[number];

export const GOAL_LABELS: Record<Goal, string> = {
  sales: "Ventas",
  whatsapp: "Mensajes de WhatsApp",
  traffic: "Tráfico a la web",
  leads: "Leads (contactos)",
  awareness: "Reconocimiento de marca",
};

/** Etiquetas de todos los objetivos de ad_campaigns (los nuevos y los de las campañas anteriores). */
export const ANY_OBJECTIVE_LABELS: Record<string, string> = { ...GOAL_LABELS, video_views: "Reproducciones e interacción" };

export const META_CTAS = ["LEARN_MORE", "SHOP_NOW", "BUY_NOW", "SIGN_UP", "CONTACT_US", "GET_OFFER", "WHATSAPP_MESSAGE"] as const;
export type MetaCta = (typeof META_CTAS)[number];
export const META_CTA_LABELS: Record<MetaCta, string> = {
  LEARN_MORE: "Más información",
  SHOP_NOW: "Comprar",
  BUY_NOW: "Comprar ahora",
  SIGN_UP: "Registrarte",
  CONTACT_US: "Contactanos",
  GET_OFFER: "Obtener oferta",
  WHATSAPP_MESSAGE: "Enviar mensaje de WhatsApp",
};

export const MATCH_TYPES = ["EXACT", "PHRASE", "BROAD"] as const;
export type MatchType = (typeof MATCH_TYPES)[number];
export const MATCH_LABELS: Record<MatchType, string> = { EXACT: "Exacta", PHRASE: "De frase", BROAD: "Amplia" };

export const BIDDINGS = ["maximize_clicks", "maximize_conversions"] as const;
export const BIDDING_LABELS: Record<(typeof BIDDINGS)[number], string> = {
  maximize_clicks: "Maximizar clics",
  maximize_conversions: "Maximizar conversiones (requiere medir conversiones)",
};

/** Límites de las plataformas (Google: anuncios de búsqueda adaptables y recursos). */
export const LIMITS = {
  googleHeadline: 30,
  googleHeadlinesMin: 3,
  googleHeadlinesMax: 15,
  googleDescription: 90,
  googleDescriptionsMin: 2,
  googleDescriptionsMax: 4,
  googlePath: 15,
  googleKeyword: 80,
  sitelinkText: 25,
  sitelinkDescription: 35,
  sitelinksMax: 8,
  callout: 25,
  calloutsMax: 10,
  metaPrimaryText: 2000,
  metaHeadline: 60,
  metaDescription: 60,
  metaVariants: 3,
} as const;

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida.");
const key = z.string().min(1).max(40);
const nameStr = (max = 120) => z.string().trim().min(1, "Falta el nombre.").max(max);

export const locationSchema = z.object({
  name: z.string().trim().min(1, "Falta la zona.").max(80),
  radius_km: z.number().int().min(1).max(80),
});
export type DraftLocation = z.infer<typeof locationSchema>;

export const budgetSchema = z.object({
  mode: z.enum(["daily", "total"]),
  amount: z.number().positive("El presupuesto tiene que ser mayor a 0.").max(1_000_000_000),
});

// --- Meta -------------------------------------------------------------------

export const metaVariantSchema = z.object({
  primary_text: z.string().trim().min(1, "Falta el texto principal.").max(LIMITS.metaPrimaryText),
  headline: z.string().trim().min(1, "Falta el título.").max(LIMITS.metaHeadline, `El título de Meta tiene que tener hasta ${LIMITS.metaHeadline} caracteres.`),
  description: z.string().trim().max(LIMITS.metaDescription, `La descripción de Meta tiene que tener hasta ${LIMITS.metaDescription} caracteres.`),
  cta: z.enum(META_CTAS),
});
export type MetaVariant = z.infer<typeof metaVariantSchema>;

export const metaAdSchema = z.object({
  key,
  name: nameStr(),
  /** Imagen o video de la Biblioteca (content_files). */
  creative_file_id: z.string().uuid().nullable(),
  variants: z.array(metaVariantSchema).min(1, "Cada anuncio necesita al menos una variante.").max(5),
});
export type MetaAdDraft = z.infer<typeof metaAdSchema>;

export const metaAdsetSchema = z.object({
  key,
  name: nameStr(),
  age_min: z.number().int().min(18).max(65),
  age_max: z.number().int().min(18).max(65),
  gender: z.enum(["all", "men", "women"]),
  locations: z.array(locationSchema).min(1, "Cada público necesita al menos una zona.").max(10),
  interests: z.array(z.string().trim().min(1).max(80)).max(10),
  ads: z.array(metaAdSchema).min(1, "Cada conjunto necesita al menos un anuncio.").max(5),
});
export type MetaAdsetDraft = z.infer<typeof metaAdsetSchema>;

const commonFields = {
  name: nameStr(),
  goal: z.enum(GOALS),
  strategy: z.string().trim().max(4000),
  kpi: z.string().trim().max(500),
  expected_results: z.string().trim().max(1000),
  budget: budgetSchema,
  start_date: dateStr,
  end_date: dateStr.nullable(),
};

export const metaDraftSchema = z.object({
  platform: z.literal("meta"),
  ...commonFields,
  destination: z.object({
    type: z.enum(["website", "whatsapp"]),
    url: z.string().trim().max(500),
    whatsapp: z.string().trim().max(40),
  }),
  adsets: z.array(metaAdsetSchema).min(1, "Falta al menos un conjunto de anuncios.").max(5),
});
export type MetaDraft = z.infer<typeof metaDraftSchema>;

// --- Google -----------------------------------------------------------------

export const keywordSchema = z.object({
  text: z.string().trim().min(1).max(LIMITS.googleKeyword, `Una palabra clave tiene que tener hasta ${LIMITS.googleKeyword} caracteres.`),
  match: z.enum(MATCH_TYPES),
});
export type DraftKeyword = z.infer<typeof keywordSchema>;

export const googleAdGroupSchema = z.object({
  key,
  name: nameStr(),
  keywords: z.array(keywordSchema).min(1, "Cada grupo necesita palabras clave.").max(50),
  headlines: z
    .array(z.string().trim().min(1).max(LIMITS.googleHeadline, `Cada título de Google tiene que tener hasta ${LIMITS.googleHeadline} caracteres.`))
    .min(LIMITS.googleHeadlinesMin, `Google pide al menos ${LIMITS.googleHeadlinesMin} títulos.`)
    .max(LIMITS.googleHeadlinesMax, `Google acepta hasta ${LIMITS.googleHeadlinesMax} títulos.`),
  descriptions: z
    .array(z.string().trim().min(1).max(LIMITS.googleDescription, `Cada descripción de Google tiene que tener hasta ${LIMITS.googleDescription} caracteres.`))
    .min(LIMITS.googleDescriptionsMin, `Google pide al menos ${LIMITS.googleDescriptionsMin} descripciones.`)
    .max(LIMITS.googleDescriptionsMax, `Google acepta hasta ${LIMITS.googleDescriptionsMax} descripciones.`),
  path1: z.string().trim().max(LIMITS.googlePath),
  path2: z.string().trim().max(LIMITS.googlePath),
});
export type GoogleAdGroupDraft = z.infer<typeof googleAdGroupSchema>;

export const sitelinkSchema = z.object({
  text: z.string().trim().min(1).max(LIMITS.sitelinkText, `El texto de un vínculo tiene que tener hasta ${LIMITS.sitelinkText} caracteres.`),
  description1: z.string().trim().max(LIMITS.sitelinkDescription),
  description2: z.string().trim().max(LIMITS.sitelinkDescription),
  url: z.string().trim().max(500),
});

export const googleDraftSchema = z.object({
  platform: z.literal("google"),
  ...commonFields,
  final_url: z.string().trim().min(1, "Falta la página de destino.").max(500),
  bidding: z.enum(BIDDINGS),
  locations: z.array(locationSchema).min(1, "Falta al menos una zona.").max(10),
  ad_groups: z.array(googleAdGroupSchema).min(1, "Falta al menos un grupo de anuncios.").max(10),
  negative_keywords: z.array(keywordSchema).max(200),
  sitelinks: z.array(sitelinkSchema).max(LIMITS.sitelinksMax),
  callouts: z.array(z.string().trim().min(1).max(LIMITS.callout, `Cada texto destacado tiene que tener hasta ${LIMITS.callout} caracteres.`)).max(LIMITS.calloutsMax),
});
export type GoogleDraft = z.infer<typeof googleDraftSchema>;

export const draftSchema = z.discriminatedUnion("platform", [metaDraftSchema, googleDraftSchema]);
export type CampaignDraft = z.infer<typeof draftSchema>;

// ---------------------------------------------------------------------------
// Pedido del formulario

export const generateRequestSchema = z.object({
  client_id: z.string().uuid(),
  platforms: z.enum(["meta", "google", "both"]),
  goal: z.enum(GOALS),
  product: z.string().trim().min(2, "Contá qué producto o servicio se promociona.").max(500),
  budget_mode: z.enum(["daily", "total"]),
  budget_amount: z.number().positive("Poné un presupuesto.").max(1_000_000_000),
  start_date: dateStr,
  end_date: dateStr.nullable(),
  locations: z.array(locationSchema).min(1, "Poné al menos una zona.").max(5),
  destination_type: z.enum(["website", "whatsapp"]),
  destination_url: z.string().trim().max(500).default(""),
  whatsapp: z.string().trim().max(40).default(""),
  notes: z.string().trim().max(3000).default(""),
});
export type GenerateRequest = z.infer<typeof generateRequestSchema>;

// ---------------------------------------------------------------------------
// Utilidades

export function newKey(prefix: string): string {
  return `${prefix}${Math.random().toString(36).slice(2, 8)}`;
}

/** Días de la campaña (inclusive). null = sin fecha de fin. */
export function campaignDays(start: string, end: string | null): number | null {
  if (!end) return null;
  const d = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
  return d > 0 ? d : null;
}

/** Presupuesto diario equivalente (para Google, que trabaja con presupuesto diario). */
export function dailyBudgetOf(d: Pick<CampaignDraft, "budget" | "start_date" | "end_date">): number {
  if (d.budget.mode === "daily") return d.budget.amount;
  const days = campaignDays(d.start_date, d.end_date) ?? 30;
  return Math.max(1, Math.round((d.budget.amount / days) * 100) / 100);
}

/** Lo máximo que puede gastar la campaña (para la confirmación de "Activar"). null = sin fecha de fin. */
export function totalSpendOf(d: Pick<CampaignDraft, "budget" | "start_date" | "end_date">, fromDate?: string): number | null {
  if (d.budget.mode === "total") return d.budget.amount;
  const start = fromDate && fromDate > d.start_date ? fromDate : d.start_date;
  const days = campaignDays(start, d.end_date);
  return days == null ? null : Math.round(d.budget.amount * days * 100) / 100;
}

export function normalizeUrl(raw: string): string {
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

export function whatsappLink(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits ? `https://wa.me/${digits}` : "";
}

function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Palabras prohibidas de la ficha de marca que aparecen en los textos del borrador. */
export function findBannedWords(d: CampaignDraft, banned: string[]): string[] {
  const words = banned.map((w) => w.trim()).filter(Boolean);
  if (!words.length) return [];
  const texts: string[] = [d.name];
  if (d.platform === "meta") {
    for (const s of d.adsets) for (const a of s.ads) for (const v of a.variants) texts.push(v.primary_text, v.headline, v.description);
  } else {
    for (const g of d.ad_groups) texts.push(...g.headlines, ...g.descriptions, g.path1, g.path2);
    texts.push(...d.callouts, ...d.sitelinks.flatMap((s) => [s.text, s.description1, s.description2]));
  }
  const hay = fold(texts.join(" \n "));
  return words.filter((w) => {
    const escaped = fold(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9ñ])${escaped}($|[^a-z0-9ñ])`, "i").test(hay);
  });
}

/**
 * Todo lo que impide crear la campaña en la plataforma, en castellano. Vacío =
 * se puede crear. Incluye las reglas de la plataforma que no entran en el
 * esquema (destino, fechas, creativos asignados, palabras prohibidas).
 */
export function draftProblems(d: unknown, ctx: { bannedWords?: string[]; today?: string } = {}): string[] {
  const parsed = draftSchema.safeParse(d);
  if (!parsed.success) {
    return Array.from(
      new Set(
        parsed.error.issues.map((i) => {
          const where = i.path.filter((p) => typeof p === "string" && !["adsets", "ads", "variants", "ad_groups"].includes(p)).join(" · ");
          return where && !/[A-ZÁÉÍÓÚ]/.test(i.message[0] ?? "") ? `${where}: ${i.message}` : i.message;
        })
      )
    ).slice(0, 12);
  }
  const draft = parsed.data;
  const problems: string[] = [];
  const today = ctx.today ?? new Date().toISOString().slice(0, 10);
  if (draft.end_date && draft.end_date < draft.start_date) problems.push("La fecha de fin es anterior a la de inicio.");
  if (draft.end_date && draft.end_date < today) problems.push("La fecha de fin ya pasó.");
  if (draft.budget.mode === "total" && !draft.end_date) problems.push("Con presupuesto total hace falta una fecha de fin.");

  if (draft.platform === "meta") {
    if (draft.destination.type === "website" && !normalizeUrl(draft.destination.url) && draft.goal !== "awareness") {
      problems.push("Falta la página de destino (landing).");
    }
    draft.adsets.forEach((s) => {
      if (s.age_max < s.age_min) problems.push(`"${s.name}": la edad máxima es menor que la mínima.`);
      s.ads.forEach((a) => {
        if (!a.creative_file_id) problems.push(`"${a.name}": falta asignarle una imagen o video de la Biblioteca.`);
      });
    });
  } else {
    if (!normalizeUrl(draft.final_url)) problems.push("La página de destino no es una URL válida.");
    draft.ad_groups.forEach((g) => {
      if (new Set(g.headlines.map((h) => h.toLowerCase())).size !== g.headlines.length) problems.push(`"${g.name}": hay títulos repetidos.`);
    });
    draft.sitelinks.forEach((s) => {
      if (!normalizeUrl(s.url)) problems.push(`Vínculo "${s.text}": la URL no es válida.`);
    });
  }

  const banned = findBannedWords(draft, ctx.bannedWords ?? []);
  if (banned.length) problems.push(`Hay palabras prohibidas por la marca: ${banned.join(", ")}.`);
  return problems;
}

// ---------------------------------------------------------------------------
// Lo que devuelve la IA. La salida estructurada no admite min/max ni largos:
// todo se corrige y valida después en normalize*().

export const aiMetaSchema = z.object({
  name: z.string().describe("Nombre de la campaña, ej: 'Ventas · Promo verano · San Rafael'."),
  strategy: z.string().describe("Estrategia en 3-6 oraciones: a quién, con qué mensaje y por qué esta estructura."),
  kpi: z.string().describe("El número a mirar y la meta, ej: 'costo por conversación debajo de $900'."),
  expected_results: z.string().describe("Qué esperar con ese presupuesto (rango aproximado y cómo lo estimaste)."),
  adsets: z
    .array(
      z.object({
        name: z.string().describe("Nombre del público, ej: 'Mujeres 25-45 · intereses deco'."),
        age_min: z.number(),
        age_max: z.number(),
        gender: z.string().describe("all, men o women"),
        interests: z.array(z.string()).describe("Intereses de Meta en español (0 a 6). Vacío = público abierto (Advantage+)."),
        ads: z
          .array(
            z.object({
              name: z.string().describe("Nombre del anuncio, ej: 'Beneficio principal'."),
              variants: z
                .array(
                  z.object({
                    primary_text: z.string().describe("Texto principal (hasta ~125 caracteres ideal, máximo 500)."),
                    headline: z.string().describe(`Título, máximo ${LIMITS.metaHeadline} caracteres (ideal 40).`),
                    description: z.string().describe(`Descripción, máximo ${LIMITS.metaDescription} caracteres (ideal 30).`),
                    cta: z.string().describe(`Uno de: ${META_CTAS.join(", ")}`),
                  })
                )
                .describe("Exactamente 3 variantes de copy distintas entre sí, para test A/B."),
            })
          )
          .describe("1 o 2 anuncios por conjunto."),
      })
    )
    .describe("1 a 3 conjuntos de anuncios (públicos distintos)."),
});
export type AiMeta = z.infer<typeof aiMetaSchema>;

export const aiGoogleSchema = z.object({
  name: z.string(),
  strategy: z.string().describe("Estrategia en 3-6 oraciones."),
  kpi: z.string(),
  expected_results: z.string(),
  ad_groups: z
    .array(
      z.object({
        name: z.string().describe("Tema del grupo, ej: 'Colchones de resortes'."),
        keywords: z
          .array(z.object({ text: z.string().describe("Palabra clave sin símbolos."), match: z.string().describe("EXACT, PHRASE o BROAD") }))
          .describe("8 a 20 palabras clave de intención de compra."),
        headlines: z.array(z.string()).describe(`Entre 10 y 15 títulos de máximo ${LIMITS.googleHeadline} caracteres cada uno (contá los caracteres).`),
        descriptions: z.array(z.string()).describe(`4 descripciones de máximo ${LIMITS.googleDescription} caracteres cada una.`),
        path1: z.string().describe(`Ruta visible 1, máximo ${LIMITS.googlePath} caracteres, sin espacios.`),
        path2: z.string().describe(`Ruta visible 2, máximo ${LIMITS.googlePath} caracteres, sin espacios. Puede ir vacía.`),
      })
    )
    .describe("1 a 3 grupos de anuncios por tema."),
  negative_keywords: z.array(z.string()).describe("10 a 30 palabras clave negativas (gratis, trabajo, usado, etc. según el rubro)."),
  sitelinks: z
    .array(
      z.object({
        text: z.string().describe(`Máximo ${LIMITS.sitelinkText} caracteres.`),
        description1: z.string().describe(`Máximo ${LIMITS.sitelinkDescription} caracteres.`),
        description2: z.string().describe(`Máximo ${LIMITS.sitelinkDescription} caracteres.`),
        path: z.string().describe("Ruta dentro de la web (ej: /contacto) o vacío para la página principal."),
      })
    )
    .describe("4 vínculos a sitios."),
  callouts: z.array(z.string()).describe(`4 a 6 textos destacados de máximo ${LIMITS.callout} caracteres (ej: 'Envíos a todo el país').`),
});
export type AiGoogle = z.infer<typeof aiGoogleSchema>;

const clampInt = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(n) ? n : min)));
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Arma el borrador de Meta a partir de la IA y del pedido. Corta lo que no entra y descarta lo inválido. */
export function normalizeMetaAi(raw: AiMeta, req: GenerateRequest): MetaDraft {
  const forceWhatsapp = req.destination_type === "whatsapp";
  const defaultCta: MetaCta = forceWhatsapp ? "WHATSAPP_MESSAGE" : req.goal === "sales" ? "SHOP_NOW" : req.goal === "leads" ? "SIGN_UP" : "LEARN_MORE";
  const adsets: MetaAdsetDraft[] = raw.adsets.slice(0, 3).map((s, i) => {
    const ageMin = clampInt(s.age_min, 18, 65);
    const ageMax = clampInt(s.age_max, ageMin, 65);
    const gender = s.gender === "men" || s.gender === "women" ? s.gender : "all";
    const ads: MetaAdDraft[] = s.ads.slice(0, 2).map((a, j) => ({
      key: `ad${i + 1}${j + 1}`,
      name: clean(a.name).slice(0, 120) || `Anuncio ${j + 1}`,
      creative_file_id: null,
      variants: a.variants
        .slice(0, LIMITS.metaVariants)
        .map((v) => {
          const cta = (META_CTAS as readonly string[]).includes(v.cta) ? (v.cta as MetaCta) : defaultCta;
          return {
            primary_text: v.primary_text.trim().slice(0, 500),
            headline: clean(v.headline).slice(0, LIMITS.metaHeadline),
            description: clean(v.description).slice(0, LIMITS.metaDescription),
            cta: forceWhatsapp ? "WHATSAPP_MESSAGE" : cta === "WHATSAPP_MESSAGE" ? defaultCta : cta,
          };
        })
        .filter((v) => v.primary_text && v.headline),
    }));
    return {
      key: `as${i + 1}`,
      name: clean(s.name).slice(0, 120) || `Público ${i + 1}`,
      age_min: ageMin,
      age_max: ageMax,
      gender,
      locations: req.locations,
      interests: s.interests.map(clean).filter(Boolean).slice(0, 6),
      ads: ads.filter((a) => a.variants.length > 0),
    };
  });
  return {
    platform: "meta",
    name: clean(raw.name).slice(0, 120) || `Campaña ${GOAL_LABELS[req.goal]}`,
    goal: req.goal,
    strategy: raw.strategy.trim().slice(0, 4000),
    kpi: raw.kpi.trim().slice(0, 500),
    expected_results: raw.expected_results.trim().slice(0, 1000),
    budget: { mode: req.budget_mode, amount: req.budget_amount },
    start_date: req.start_date,
    end_date: req.end_date,
    destination: { type: req.destination_type, url: normalizeUrl(req.destination_url), whatsapp: req.whatsapp },
    adsets: adsets.filter((s) => s.ads.length > 0),
  };
}

function cleanKeyword(s: string): string {
  // Google no acepta varios símbolos en palabras clave.
  return clean(s.replace(/[!@%,*=+<>^|~;"[\]{}()]/g, " ")).toLowerCase().slice(0, LIMITS.googleKeyword);
}

function fitsAll(list: string[], max: number, limit: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const t = clean(raw);
    // Lo que no entra se descarta (no se corta a mitad de palabra).
    if (!t || t.length > limit || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

const pathPart = (s: string) => clean(s).replace(/\s+/g, "-").replace(/[^\p{L}\p{N}-]/gu, "").slice(0, LIMITS.googlePath);

/** Arma el borrador de Google a partir de la IA y del pedido. Los largos se validan acá. */
export function normalizeGoogleAi(raw: AiGoogle, req: GenerateRequest): GoogleDraft {
  const site = normalizeUrl(req.destination_url) || whatsappLink(req.whatsapp);
  const origin = (() => {
    try {
      return site.startsWith("https://wa.me") ? "" : new URL(site).origin;
    } catch {
      return "";
    }
  })();
  const ad_groups: GoogleAdGroupDraft[] = raw.ad_groups.slice(0, 3).map((g, i) => ({
    key: `ag${i + 1}`,
    name: clean(g.name).slice(0, 120) || `Grupo ${i + 1}`,
    keywords: g.keywords
      .map((k) => ({ text: cleanKeyword(k.text), match: (MATCH_TYPES as readonly string[]).includes(k.match) ? (k.match as MatchType) : "PHRASE" }))
      .filter((k, idx, arr) => k.text && arr.findIndex((x) => x.text === k.text && x.match === k.match) === idx)
      .slice(0, 30),
    headlines: fitsAll(g.headlines, LIMITS.googleHeadlinesMax, LIMITS.googleHeadline),
    descriptions: fitsAll(g.descriptions, LIMITS.googleDescriptionsMax, LIMITS.googleDescription),
    path1: pathPart(g.path1),
    path2: pathPart(g.path2),
  }));
  return {
    platform: "google",
    name: clean(raw.name).slice(0, 120) || `Búsqueda · ${GOAL_LABELS[req.goal]}`,
    goal: req.goal,
    strategy: raw.strategy.trim().slice(0, 4000),
    kpi: raw.kpi.trim().slice(0, 500),
    expected_results: raw.expected_results.trim().slice(0, 1000),
    budget: { mode: req.budget_mode, amount: req.budget_amount },
    start_date: req.start_date,
    end_date: req.end_date,
    final_url: site,
    bidding: req.goal === "sales" || req.goal === "leads" ? "maximize_conversions" : "maximize_clicks",
    locations: req.locations,
    ad_groups,
    negative_keywords: raw.negative_keywords
      .map((t) => ({ text: cleanKeyword(t), match: "PHRASE" as MatchType }))
      .filter((k, idx, arr) => k.text && arr.findIndex((x) => x.text === k.text) === idx)
      .slice(0, 50),
    sitelinks: origin
      ? raw.sitelinks
          .map((s) => ({
            text: clean(s.text),
            description1: clean(s.description1),
            description2: clean(s.description2),
            url: normalizeUrl(`${origin}${s.path?.startsWith("/") ? s.path : `/${s.path ?? ""}`}`.replace(/\/+$/, "")) || origin,
          }))
          .filter((s) => s.text && s.text.length <= LIMITS.sitelinkText && s.description1.length <= LIMITS.sitelinkDescription && s.description2.length <= LIMITS.sitelinkDescription)
          .slice(0, 4)
      : [],
    callouts: fitsAll(raw.callouts, 6, LIMITS.callout),
  };
}
