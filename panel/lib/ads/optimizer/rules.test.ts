import { describe, expect, it } from "vitest";
import { emptyMetrics, withRatios, type NormalizedMetrics } from "@/lib/adplatforms/types";
import { changeBudget, evaluateRules, type AdEntity, type BudgetHolder, type RuleContext, type Windows } from "./rules";
import { autopilotAllows, daysLeftInMonth, type AutopilotContext } from "./guardrails";

const m = (p: Partial<NormalizedMetrics>): NormalizedMetrics => withRatios({ ...emptyMetrics(), ...p });
const w = (d7: Partial<NormalizedMetrics>, d3: Partial<NormalizedMetrics> = d7, d14: Partial<NormalizedMetrics> = d7): Windows => ({ d3: m(d3), d7: m(d7), d14: m(d14) });

const ctx = (p: Partial<RuleContext> = {}): RuleContext => ({
  currency: "ARS",
  minSpend: 1000,
  maxChangePct: 20,
  monthlyBudget: null,
  monthSpend: 0,
  dailyTotal: 10000,
  daysLeft: 10,
  ...p,
});

const ad = (id: string, group: string, metrics: Windows, platform: "meta" | "google" = "meta"): AdEntity => ({
  platform,
  accountId: "acc",
  id,
  name: `Anuncio ${id}`,
  campaignId: "c1",
  campaignName: "Campaña",
  groupId: group,
  m: metrics,
});

const holder = (id: string, daily: number, metrics: Windows, campaignId = id): BudgetHolder => ({
  platform: "meta",
  accountId: "acc",
  level: "meta_campaign",
  id,
  name: `Campaña ${id}`,
  campaignId,
  campaignName: `Campaña ${id}`,
  dailyBudget: daily,
  m: metrics,
});

describe("reglas: anuncios", () => {
  it("pausa un anuncio con CTR bajo y gasto, si no es el último del conjunto", () => {
    const bad = ad("a1", "s1", w({ impressions: 5000, clicks: 10, spend: 3000 }));
    const good = ad("a2", "s1", w({ impressions: 5000, clicks: 100, spend: 3000, conversions: 5 }));
    const recs = evaluateRules({ ads: [bad, good], budgets: [], searchTerms: [], ctx: ctx() });
    expect(recs.filter((r) => r.kind === "pause_ad").map((r) => r.targetId)).toEqual(["a1"]);
  });

  it("nunca propone pausar el último anuncio activo del conjunto", () => {
    const bad = ad("a1", "s1", w({ impressions: 5000, clicks: 10, spend: 3000 }));
    const recs = evaluateRules({ ads: [bad], budgets: [], searchTerms: [], ctx: ctx() });
    expect(recs.some((r) => r.kind === "pause_ad")).toBe(false);
  });

  it("con dos anuncios malos en el mismo conjunto, pausa solo uno", () => {
    const a = ad("a1", "s1", w({ impressions: 5000, clicks: 10, spend: 3000 }));
    const b = ad("a2", "s1", w({ impressions: 5000, clicks: 10, spend: 3000 }));
    const recs = evaluateRules({ ads: [a, b], budgets: [], searchTerms: [], ctx: ctx() });
    expect(recs.filter((r) => r.kind === "pause_ad")).toHaveLength(1);
  });

  it("no toca campañas en aprendizaje", () => {
    const a = ad("a1", "s1", w({ impressions: 5000, clicks: 10, spend: 3000 }));
    const b = ad("a2", "s1", w({ impressions: 5000, clicks: 200, spend: 3000 }));
    const recs = evaluateRules({ ads: [a, b], budgets: [], searchTerms: [], ctx: ctx({ learningCampaigns: new Set(["c1"]) }) });
    expect(recs).toHaveLength(0);
  });

  it("propone rotar el creativo con frecuencia alta y CTR cayendo", () => {
    const tired = ad("a1", "s1", { d3: m({ impressions: 1000, clicks: 5, frequency: 3.5 }), d7: m({ impressions: 3000, clicks: 30, frequency: 3.4 }), d14: m({ impressions: 6000, clicks: 90, frequency: 3 }) });
    const recs = evaluateRules({ ads: [tired], budgets: [], searchTerms: [], ctx: ctx({ minSpend: 1_000_000 }) });
    expect(recs.map((r) => r.kind)).toEqual(["rotate_creative"]);
  });
});

describe("reglas: presupuestos", () => {
  it("sube el que consigue resultados más barato y baja el caro, respetando el % máximo", () => {
    const cheap = holder("c1", 5000, w({ spend: 20000, conversions: 20 }));
    const pricey = holder("c2", 5000, w({ spend: 20000, conversions: 4 }));
    const recs = evaluateRules({ ads: [], budgets: [cheap, pricey], searchTerms: [], ctx: ctx() });
    const raise = recs.find((r) => r.kind === "raise_budget")!;
    const lower = recs.find((r) => r.kind === "lower_budget")!;
    expect(raise.targetId).toBe("c1");
    expect(raise.proposed).toBe(6000);
    expect(lower.targetId).toBe("c2");
    expect(lower.proposed).toBe(4000);
  });

  it("no sube si la proyección del mes pasa el presupuesto mensual", () => {
    const cheap = holder("c1", 5000, w({ spend: 20000, conversions: 20 }));
    const pricey = holder("c2", 5000, w({ spend: 20000, conversions: 4 }));
    const recs = evaluateRules({ ads: [], budgets: [cheap, pricey], searchTerms: [], ctx: ctx({ monthlyBudget: 150000, monthSpend: 50000 }) });
    expect(recs.some((r) => r.kind === "raise_budget")).toBe(false);
  });

  it("con el tope mensual alcanzado propone pausar todo (y nada más)", () => {
    const a = holder("c1", 5000, w({ spend: 20000, conversions: 20 }));
    const recs = evaluateRules({ ads: [], budgets: [a], searchTerms: [], ctx: ctx({ monthlyBudget: 100000, monthSpend: 100500 }) });
    expect(recs.map((r) => [r.kind, r.source])).toEqual([["pause_campaign", "cap"]]);
  });

  it("baja el presupuesto de lo que gasta sin resultados", () => {
    const zero = holder("c1", 5000, w({ spend: 30000, conversions: 0 }));
    const recs = evaluateRules({ ads: [], budgets: [zero], searchTerms: [], ctx: ctx() });
    expect(recs.map((r) => r.kind)).toEqual(["lower_budget"]);
  });
});

describe("reglas: negativas de Google", () => {
  it("propone como negativa un término con clics y costo sin conversiones", () => {
    const recs = evaluateRules({
      ads: [],
      budgets: [],
      searchTerms: [
        { accountId: "acc", campaignId: "g1", campaignName: "Búsqueda", term: "gratis", cost: 2000, clicks: 12, conversions: 0 },
        { accountId: "acc", campaignId: "g1", campaignName: "Búsqueda", term: "service auto", cost: 5000, clicks: 30, conversions: 3 },
      ],
      ctx: ctx(),
    });
    expect(recs.map((r) => [r.kind, r.payload.term])).toEqual([["add_negative", "gratis"]]);
  });
});

describe("changeBudget", () => {
  it("nunca supera el % máximo por redondeo", () => {
    expect(changeBudget(1234, 20, 20)).toBeLessThanOrEqual(1234 * 1.2);
    expect(changeBudget(1234, -20, 20)).toBeGreaterThanOrEqual(1234 * 0.8);
    expect(changeBudget(5000, 50, 20)).toBe(6000);
  });
});

describe("piloto automático: límites", () => {
  const base: AutopilotContext = {
    globalKill: false,
    enabled: true,
    maxChangePct: 20,
    monthlyBudget: 300000,
    monthSpend: 100000,
    dailyTotal: 10000,
    daysLeft: 10,
    panelCampaigns: new Set(["c1"]),
    changedRecently: new Set(),
  };
  const raise = { kind: "raise_budget" as const, targetId: "c1", campaignId: "c1", current: 5000, proposed: 6000 };

  it("aplica una suba dentro de los límites", () => {
    expect(autopilotAllows(raise, base)).toEqual({ ok: true });
  });
  it("apagado de emergencia global y piloto apagado frenan todo", () => {
    expect(autopilotAllows(raise, { ...base, globalKill: true }).ok).toBe(false);
    expect(autopilotAllows(raise, { ...base, enabled: false }).ok).toBe(false);
  });
  it("solo campañas del panel", () => {
    expect(autopilotAllows({ ...raise, campaignId: "otra" }, base).ok).toBe(false);
  });
  it("no supera el % máximo por día", () => {
    expect(autopilotAllows({ ...raise, proposed: 7000 }, base).ok).toBe(false);
  });
  it("nunca proyecta pasarse del presupuesto mensual, y sin tope no sube", () => {
    expect(autopilotAllows(raise, { ...base, monthlyBudget: 200000 }).ok).toBe(false);
    expect(autopilotAllows(raise, { ...base, monthlyBudget: null }).ok).toBe(false);
  });
  it("un cambio por objetivo cada 24 h", () => {
    expect(autopilotAllows(raise, { ...base, changedRecently: new Set(["c1"]) }).ok).toBe(false);
  });
  it("no crea ni hace cosas que no sean pausar o cambiar presupuesto", () => {
    expect(autopilotAllows({ kind: "add_negative", targetId: "x", campaignId: "c1", current: null, proposed: null }, base).ok).toBe(false);
    expect(autopilotAllows({ kind: "rotate_creative", targetId: "x", campaignId: "c1", current: null, proposed: null }, base).ok).toBe(false);
    expect(autopilotAllows({ kind: "pause_ad", targetId: "x", campaignId: "c1", current: null, proposed: null }, base).ok).toBe(true);
  });
  it("días que quedan del mes", () => {
    expect(daysLeftInMonth(new Date("2026-12-17T15:00:00Z"))).toBe(15);
    expect(daysLeftInMonth(new Date("2027-01-01T02:00:00Z"))).toBe(1); // todavía es 31/12 en Argentina
  });
});
