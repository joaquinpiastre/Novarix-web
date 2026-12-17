// Formato común de Meta y Google. Sin imports de servidor: lo usan también
// las pantallas.

export type AdPlatform = "meta" | "google";

export const PLATFORM_LABELS: Record<AdPlatform, string> = {
  meta: "Meta Ads",
  google: "Google Ads",
};

/** Totales normalizados de un período. null = la plataforma no da ese dato. */
export interface NormalizedMetrics {
  spend: number;
  impressions: number;
  /** Personas únicas. Google Búsqueda no lo informa. */
  reach: number | null;
  clicks: number;
  /** % (ej: 1.25 = 1,25%) */
  ctr: number | null;
  cpc: number | null;
  cpm: number | null;
  /** Compras + leads (Meta) / conversiones (Google). */
  conversions: number;
  /** Costo por conversión. */
  cpa: number | null;
  conversionValue: number;
  roas: number | null;
  /** Conversaciones de WhatsApp/mensajes iniciadas (solo Meta). */
  messages: number | null;
  /** Frecuencia promedio (solo Meta). */
  frequency: number | null;
}

export interface CampaignMetricsRow {
  platform: AdPlatform;
  accountId: string; // ad_accounts.id
  externalId: string;
  name: string;
  /** Estado configurado (ACTIVE/PAUSED, ENABLED/PAUSED...). */
  status: string;
  /** Estado real de entrega, si la plataforma lo da (DISAPPROVED, WITH_ISSUES...). */
  effectiveStatus: string | null;
  /** Presupuesto diario en la moneda de la cuenta, si tiene. */
  dailyBudget: number | null;
  metrics: NormalizedMetrics;
}

export interface PlatformBlock {
  platform: AdPlatform;
  accountId: string;
  accountExternalId: string;
  accountName: string;
  currency: string;
  current: NormalizedMetrics;
  previous: NormalizedMetrics | null;
  campaigns: CampaignMetricsRow[];
  /** Anuncios rechazados por la plataforma, con el motivo. */
  rejections: { adId: string; adName: string; campaignName: string; reason: string }[];
}

export interface AdsDashboard {
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  blocks: PlatformBlock[];
  /** Errores por cuenta (la otra plataforma igual se muestra). */
  errors: { accountId: string; platform: AdPlatform; accountName: string; message: string }[];
  fetchedAt: string;
}

export function emptyMetrics(): NormalizedMetrics {
  return {
    spend: 0,
    impressions: 0,
    reach: null,
    clicks: 0,
    ctr: null,
    cpc: null,
    cpm: null,
    conversions: 0,
    cpa: null,
    conversionValue: 0,
    roas: null,
    messages: null,
    frequency: null,
  };
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** Calcula los ratios a partir de los totales (no se confía en los ratios de cada plataforma al sumar). */
export function withRatios(m: NormalizedMetrics): NormalizedMetrics {
  return {
    ...m,
    spend: round(m.spend),
    ctr: m.impressions > 0 ? round((m.clicks / m.impressions) * 100) : null,
    cpc: m.clicks > 0 ? round(m.spend / m.clicks) : null,
    cpm: m.impressions > 0 ? round((m.spend / m.impressions) * 1000) : null,
    cpa: m.conversions > 0 ? round(m.spend / m.conversions) : null,
    roas: m.spend > 0 && m.conversionValue > 0 ? round(m.conversionValue / m.spend) : null,
  };
}

/** Suma métricas (de la misma moneda). Alcance y frecuencia no se pueden sumar entre campañas: quedan null. */
export function sumMetrics(list: NormalizedMetrics[]): NormalizedMetrics {
  const out = emptyMetrics();
  let messages: number | null = null;
  for (const m of list) {
    out.spend += m.spend;
    out.impressions += m.impressions;
    out.clicks += m.clicks;
    out.conversions += m.conversions;
    out.conversionValue += m.conversionValue;
    if (m.messages != null) messages = (messages ?? 0) + m.messages;
  }
  out.messages = messages;
  return withRatios(out);
}

/** Variación % entre dos valores (null si no se puede calcular). */
export function deltaPct(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** Período anterior de la misma cantidad de días, pegado al elegido. */
export function previousRange(from: string, to: string): { prevFrom: string; prevTo: string } {
  const day = 86_400_000;
  const f = Date.parse(`${from}T00:00:00Z`);
  const t = Date.parse(`${to}T00:00:00Z`);
  const days = Math.round((t - f) / day) + 1;
  const prevTo = new Date(f - day);
  const prevFrom = new Date(f - days * day);
  return { prevFrom: prevFrom.toISOString().slice(0, 10), prevTo: prevTo.toISOString().slice(0, 10) };
}

export function formatAdMoney(amount: number | null | undefined, currency: string): string {
  if (amount == null) return "—";
  try {
    return new Intl.NumberFormat("es-AR", { style: "currency", currency, maximumFractionDigits: amount < 100 ? 2 : 0 }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString("es-AR")}`;
  }
}
