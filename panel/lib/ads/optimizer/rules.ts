// Reglas fijas del optimizador (sin servidor: se testean solas).
// Reciben las métricas en vivo de 3, 7 y 14 días y devuelven propuestas
// concretas con el motivo y los números. La IA después solo las explica:
// nunca inventa acciones.

import { withRatios, emptyMetrics, type AdPlatform, type NormalizedMetrics } from "@/lib/adplatforms/types";

export type RecKind = "pause_ad" | "pause_campaign" | "raise_budget" | "lower_budget" | "add_negative" | "rotate_creative";

export const REC_KIND_LABELS: Record<RecKind, string> = {
  pause_ad: "Pausar anuncio",
  pause_campaign: "Pausar campaña",
  raise_budget: "Subir presupuesto",
  lower_budget: "Bajar presupuesto",
  add_negative: "Agregar palabra clave negativa",
  rotate_creative: "Cambiar el creativo",
};

export interface Windows {
  d3: NormalizedMetrics;
  d7: NormalizedMetrics;
  d14: NormalizedMetrics;
}

export interface AdEntity {
  platform: AdPlatform;
  accountId: string;
  /** Meta: id del anuncio. Google: resource name del ad_group_ad. */
  id: string;
  name: string;
  campaignId: string;
  campaignName: string;
  /** Conjunto (Meta) o grupo de anuncios (Google). */
  groupId: string;
  m: Windows;
}

export interface BudgetHolder {
  platform: AdPlatform;
  accountId: string;
  /** meta_campaign / meta_adset: id en Meta. google_budget: resource name del presupuesto. */
  level: "meta_campaign" | "meta_adset" | "google_budget";
  id: string;
  name: string;
  campaignId: string;
  campaignName: string;
  dailyBudget: number;
  m: Windows;
}

export interface SearchTerm {
  accountId: string;
  campaignId: string;
  campaignName: string;
  term: string;
  cost: number;
  clicks: number;
  conversions: number;
}

export interface RuleContext {
  currency: string;
  /** Gasto mínimo para juzgar algo (en la moneda de la cuenta). */
  minSpend: number;
  /** % máximo de cambio de presupuesto. */
  maxChangePct: number;
  monthlyBudget: number | null;
  /** Gasto del mes hasta hoy (todas las cuentas del cliente). */
  monthSpend: number;
  /** Suma de los presupuestos diarios activos. */
  dailyTotal: number;
  /** Días que quedan del mes, contando hoy. */
  daysLeft: number;
  /** Campañas que tienen menos de 3 días (fase de aprendizaje): no se tocan. */
  learningCampaigns?: Set<string>;
}

export interface RecProposal {
  platform: AdPlatform;
  accountId: string;
  kind: RecKind;
  targetLevel: "ad" | "campaign" | "meta_campaign" | "meta_adset" | "google_budget" | "keyword";
  targetId: string;
  targetName: string;
  campaignId: string;
  campaignName: string;
  current: number | null;
  proposed: number | null;
  payload: Record<string, unknown>;
  reason: string;
  metrics: Record<string, unknown>;
  source: "rule" | "cap";
}

// Umbrales (deliberadamente conservadores).
export const THRESHOLDS = {
  /** CTR mínimo (%) de un anuncio con suficiente exposición. */
  ctrMin: { meta: 0.6, google: 1.5 },
  minImpressions: 1000,
  /** Frecuencia a partir de la cual el público ya vio demasiado el anuncio. */
  frequencyMax: 3,
  /** Resultados mínimos para comparar costos por resultado. */
  minResults: 3,
  /** Mejor costo por resultado que el promedio para escalar (0.8 = 20% más barato). */
  scaleIfCpaBelow: 0.8,
  /** Peor costo por resultado que el promedio para bajar (1.5 = 50% más caro). */
  shrinkIfCpaAbove: 1.5,
  /** Clics mínimos de un término de búsqueda sin conversiones para sugerir negativa. */
  negativeMinClicks: 5,
  negativesPerRun: 10,
  /** % del tope mensual a partir del cual se avisa. */
  monthlyWarnPct: 85,
} as const;

/** Resultados: compras/leads/conversiones + conversaciones iniciadas. */
export function results(m: NormalizedMetrics): number {
  return m.conversions + (m.messages ?? 0);
}

export function costPerResult(m: NormalizedMetrics): number | null {
  const r = results(m);
  return r > 0 ? Math.round((m.spend / r) * 100) / 100 : null;
}

const pct = (n: number | null) => (n == null ? "—" : `${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}%`);
const money = (n: number, currency: string) => {
  try {
    return new Intl.NumberFormat("es-AR", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
  } catch {
    return `${currency} ${Math.round(n)}`;
  }
};

/** Redondea un presupuesto a algo prolijo (sin centavos). */
export function roundBudget(n: number): number {
  if (n >= 1000) return Math.round(n / 10) * 10;
  return Math.round(n);
}

/** Nuevo presupuesto aplicando un % (con signo), redondeado y sin pasarse del % máximo. */
export function changeBudget(current: number, pctChange: number, maxPct: number): number {
  const clamped = Math.max(-maxPct, Math.min(maxPct, pctChange));
  let next = roundBudget(current * (1 + clamped / 100));
  // El redondeo no puede hacer que el cambio supere el máximo.
  const maxUp = current * (1 + maxPct / 100);
  const maxDown = current * (1 - maxPct / 100);
  if (next > maxUp) next = Math.floor(maxUp);
  if (next < maxDown) next = Math.ceil(maxDown);
  return Math.max(1, next);
}

function snapshot(m: Windows) {
  const s = (x: NormalizedMetrics) => ({ spend: x.spend, impressions: x.impressions, clicks: x.clicks, ctr: x.ctr, results: results(x), cpr: costPerResult(x), roas: x.roas, frequency: x.frequency });
  return { d3: s(m.d3), d7: s(m.d7), d14: s(m.d14) };
}

export function evaluateRules(input: { ads: AdEntity[]; budgets: BudgetHolder[]; searchTerms: SearchTerm[]; ctx: RuleContext }): RecProposal[] {
  const { ads, budgets, searchTerms, ctx } = input;
  const out: RecProposal[] = [];
  const learning = ctx.learningCampaigns ?? new Set<string>();

  // --- Tope mensual: si ya se gastó todo, se pausan las campañas (prioridad absoluta).
  if (ctx.monthlyBudget && ctx.monthSpend >= ctx.monthlyBudget) {
    const seen = new Set<string>();
    for (const b of budgets) {
      if (seen.has(b.campaignId)) continue;
      seen.add(b.campaignId);
      out.push({
        platform: b.platform,
        accountId: b.accountId,
        kind: "pause_campaign",
        targetLevel: "campaign",
        targetId: b.campaignId,
        targetName: b.campaignName,
        campaignId: b.campaignId,
        campaignName: b.campaignName,
        current: null,
        proposed: null,
        payload: {},
        reason: `Se gastó ${money(ctx.monthSpend, ctx.currency)} este mes y el tope mensual es ${money(ctx.monthlyBudget, ctx.currency)}.`,
        metrics: { month_spend: ctx.monthSpend, monthly_budget: ctx.monthlyBudget },
        source: "cap",
      });
    }
    return out;
  }

  // --- Anuncios: CTR bajo con gasto, o frecuencia alta con CTR cayendo.
  const activeByGroup = new Map<string, number>();
  for (const a of ads) activeByGroup.set(a.groupId, (activeByGroup.get(a.groupId) ?? 0) + 1);
  const pausedPerGroup = new Map<string, number>();

  for (const a of ads) {
    if (learning.has(a.campaignId)) continue;
    const m7 = a.m.d7;
    const ctrMin = THRESHOLDS.ctrMin[a.platform];
    const remaining = (activeByGroup.get(a.groupId) ?? 0) - (pausedPerGroup.get(a.groupId) ?? 0);
    const lowCtr = m7.impressions >= THRESHOLDS.minImpressions && m7.ctr != null && m7.ctr < ctrMin && m7.spend >= ctx.minSpend;
    const noResults = m7.spend >= ctx.minSpend * 2 && results(a.m.d14) === 0;
    // Nunca se pausa el último anuncio activo de un conjunto/grupo.
    if ((lowCtr || noResults) && remaining > 1) {
      pausedPerGroup.set(a.groupId, (pausedPerGroup.get(a.groupId) ?? 0) + 1);
      out.push({
        platform: a.platform,
        accountId: a.accountId,
        kind: "pause_ad",
        targetLevel: "ad",
        targetId: a.id,
        targetName: a.name,
        campaignId: a.campaignId,
        campaignName: a.campaignName,
        current: null,
        proposed: null,
        payload: { group_id: a.groupId },
        reason: lowCtr
          ? `CTR de ${pct(m7.ctr)} en 7 días (mínimo ${pct(ctrMin)}) con ${money(m7.spend, ctx.currency)} gastados.`
          : `Gastó ${money(m7.spend, ctx.currency)} en 7 días y no trajo resultados en 14.`,
        metrics: snapshot(a.m),
        source: "rule",
      });
      continue;
    }
    if (a.platform === "meta" && (a.m.d7.frequency ?? 0) > THRESHOLDS.frequencyMax) {
      const ctr3 = a.m.d3.ctr;
      const ctr14 = a.m.d14.ctr;
      const falling = ctr3 != null && ctr14 != null && ctr3 < ctr14 * 0.8;
      if (falling) {
        out.push({
          platform: a.platform,
          accountId: a.accountId,
          kind: "rotate_creative",
          targetLevel: "ad",
          targetId: a.id,
          targetName: a.name,
          campaignId: a.campaignId,
          campaignName: a.campaignName,
          current: a.m.d7.frequency,
          proposed: null,
          payload: { group_id: a.groupId },
          reason: `Frecuencia de ${a.m.d7.frequency} en 7 días (más de ${THRESHOLDS.frequencyMax}) y el CTR bajó de ${pct(ctr14)} a ${pct(ctr3)}: el público ya lo vio demasiado.`,
          metrics: snapshot(a.m),
          source: "rule",
        });
      }
    }
  }

  // --- Presupuestos: escalar el que mejor rinde, bajar el que peor rinde.
  const judged = budgets.filter((b) => !learning.has(b.campaignId) && b.m.d7.spend >= ctx.minSpend);
  const totalSpend = judged.reduce((s, b) => s + b.m.d7.spend, 0);
  const totalResults = judged.reduce((s, b) => s + results(b.m.d7), 0);
  const avgCpr = totalResults > 0 ? totalSpend / totalResults : null;
  const withRoas = judged.filter((b) => b.m.d7.roas != null);

  if (judged.length >= 1 && avgCpr != null) {
    const candidates = judged
      .filter((b) => results(b.m.d7) >= THRESHOLDS.minResults && costPerResult(b.m.d7) != null)
      .sort((a, b) => costPerResult(a.m.d7)! - costPerResult(b.m.d7)!);
    const best = candidates[0];
    // Con un solo presupuesto se escala si tiene resultados sostenidos (3 y 7 días) y costo estable.
    const stable = best && costPerResult(best.m.d3) != null && costPerResult(best.m.d3)! <= costPerResult(best.m.d7)! * 1.2;
    const beatsAvg = best && (judged.length === 1 ? stable : costPerResult(best.m.d7)! <= avgCpr * THRESHOLDS.scaleIfCpaBelow);
    if (best && beatsAvg) {
      const next = changeBudget(best.dailyBudget, ctx.maxChangePct, ctx.maxChangePct);
      const projected = ctx.monthSpend + (ctx.dailyTotal - best.dailyBudget + next) * ctx.daysLeft;
      const fits = !ctx.monthlyBudget || projected <= ctx.monthlyBudget;
      if (next > best.dailyBudget && fits) {
        out.push({
          platform: best.platform,
          accountId: best.accountId,
          kind: "raise_budget",
          targetLevel: best.level,
          targetId: best.id,
          targetName: best.name,
          campaignId: best.campaignId,
          campaignName: best.campaignName,
          current: best.dailyBudget,
          proposed: next,
          payload: { level: best.level },
          reason:
            judged.length === 1
              ? `Trae resultados a ${money(costPerResult(best.m.d7)!, ctx.currency)} cada uno (7 días) y se mantiene en los últimos 3 días.`
              : `Es lo que más barato consigue resultados: ${money(costPerResult(best.m.d7)!, ctx.currency)} por resultado contra ${money(avgCpr, ctx.currency)} de promedio (7 días).`,
          metrics: { ...snapshot(best.m), avg_cpr: Math.round(avgCpr * 100) / 100, projected_month: Math.round(projected) },
          source: "rule",
        });
      }
    }
  } else if (withRoas.length >= 2) {
    // Sin resultados contables pero con valor de compras: se escala el de mejor ROAS.
    const best = [...withRoas].sort((a, b) => (b.m.d7.roas ?? 0) - (a.m.d7.roas ?? 0))[0];
    const next = changeBudget(best.dailyBudget, ctx.maxChangePct, ctx.maxChangePct);
    const projected = ctx.monthSpend + (ctx.dailyTotal - best.dailyBudget + next) * ctx.daysLeft;
    if (next > best.dailyBudget && (!ctx.monthlyBudget || projected <= ctx.monthlyBudget)) {
      out.push({
        platform: best.platform,
        accountId: best.accountId,
        kind: "raise_budget",
        targetLevel: best.level,
        targetId: best.id,
        targetName: best.name,
        campaignId: best.campaignId,
        campaignName: best.campaignName,
        current: best.dailyBudget,
        proposed: next,
        payload: { level: best.level },
        reason: `Tiene el mejor retorno: ${best.m.d7.roas} veces lo invertido en 7 días.`,
        metrics: { ...snapshot(best.m), projected_month: Math.round(projected) },
        source: "rule",
      });
    }
  }

  for (const b of judged) {
    if (out.some((r) => r.targetId === b.id)) continue;
    const cpr = costPerResult(b.m.d7);
    const zero = results(b.m.d7) === 0 && b.m.d7.spend >= ctx.minSpend * 2;
    const expensive = cpr != null && avgCpr != null && judged.length >= 2 && cpr >= avgCpr * THRESHOLDS.shrinkIfCpaAbove;
    if (!zero && !expensive) continue;
    const next = changeBudget(b.dailyBudget, -ctx.maxChangePct, ctx.maxChangePct);
    if (next >= b.dailyBudget) continue;
    out.push({
      platform: b.platform,
      accountId: b.accountId,
      kind: "lower_budget",
      targetLevel: b.level,
      targetId: b.id,
      targetName: b.name,
      campaignId: b.campaignId,
      campaignName: b.campaignName,
      current: b.dailyBudget,
      proposed: next,
      payload: { level: b.level },
      reason: zero
        ? `Gastó ${money(b.m.d7.spend, ctx.currency)} en 7 días sin resultados.`
        : `Cada resultado cuesta ${money(cpr!, ctx.currency)}, bastante más que el promedio (${money(avgCpr!, ctx.currency)}).`,
      metrics: { ...snapshot(b.m), avg_cpr: avgCpr != null ? Math.round(avgCpr * 100) / 100 : null },
      source: "rule",
    });
  }

  // --- Google: términos de búsqueda que gastan sin convertir -> negativas.
  const terms = searchTerms
    .filter((t) => t.conversions === 0 && t.clicks >= THRESHOLDS.negativeMinClicks && t.cost >= ctx.minSpend * 0.5 && !learning.has(t.campaignId))
    .sort((a, b) => b.cost - a.cost)
    .slice(0, THRESHOLDS.negativesPerRun);
  for (const t of terms) {
    out.push({
      platform: "google",
      accountId: t.accountId,
      kind: "add_negative",
      targetLevel: "keyword",
      targetId: `${t.campaignId}:${t.term.toLowerCase()}`,
      targetName: t.term,
      campaignId: t.campaignId,
      campaignName: t.campaignName,
      current: null,
      proposed: null,
      payload: { term: t.term },
      reason: `La búsqueda "${t.term}" se llevó ${t.clicks} clics y ${money(t.cost, ctx.currency)} en 14 días sin ninguna conversión.`,
      metrics: { cost: t.cost, clicks: t.clicks, conversions: t.conversions },
      source: "rule",
    });
  }

  return out;
}

/** Gasto mínimo para juzgar: el configurado, o ~1 día del presupuesto promedio. */
export function defaultMinSpend(configured: number | null, dailyTotal: number, holders: number): number {
  if (configured && configured > 0) return configured;
  const perHolder = holders > 0 ? dailyTotal / holders : dailyTotal;
  return Math.max(1, Math.round(perHolder));
}

export function emptyWindows(): Windows {
  const e = withRatios(emptyMetrics());
  return { d3: e, d7: e, d14: e };
}
