import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ query: vi.fn(), queryOne: vi.fn() }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
vi.mock("@/lib/usage/record", () => ({ recordAiUsage: vi.fn() }));
vi.mock("@/lib/jobs/queue", () => ({ getBoss: vi.fn(), ADS_BUILD_JOB: "ads-build" }));

const { applyGuardrails } = await import("./autopilot");
type Campaign = Parameters<typeof applyGuardrails>[0];
type Ad = Parameters<typeof applyGuardrails>[1][number];

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

const campaign = (over: Partial<Campaign> = {}): Campaign =>
  ({ id: "c1", daily_budget: 10000, max_daily_budget: 15000, max_change_pct: 20, last_budget_change_at: null, currency: "ARS", ...over }) as Campaign;

const stats = (spend: number, results: number) => ({ spend, results, cost_per_result: results ? spend / results : null, impressions: 0, reach: 0, clicks: 0, ctr: null, frequency: null });
const ad = (id: string, over: Partial<Ad> = {}): Ad => ({ id, meta_ad_id: `m-${id}`, status: "active", position: 0, headline: id, stats: stats(20000, 10), ...over }) as Ad;

const decision = (actions: { type: string; ad_id?: string; daily_budget?: number }[]) => ({
  summary: "x",
  actions: actions.map((a) => ({ ad_id: "", daily_budget: 0, reason: "porque", ...a })),
});

describe("applyGuardrails (topes del piloto automático)", () => {
  it("una suba de presupuesto se limita al % máximo y al tope diario", () => {
    const r = applyGuardrails(campaign(), [ad("a")], decision([{ type: "set_budget", daily_budget: 50000 }]));
    expect(r.actions).toEqual([{ type: "set_budget", dailyBudget: 12000, reason: "porque" }]);

    const capped = applyGuardrails(campaign({ max_daily_budget: 11000 }), [ad("a")], decision([{ type: "set_budget", daily_budget: 50000 }]));
    expect(capped.actions[0].dailyBudget).toBe(11000);
  });

  it("no cambia el presupuesto si se cambió hace menos de 3 días", () => {
    const r = applyGuardrails(campaign({ last_budget_change_at: hoursAgo(24) }), [ad("a")], decision([{ type: "set_budget", daily_budget: 12000 }]));
    expect(r.actions).toEqual([]);
    expect(r.dropped[0]).toMatch(/menos de 3 días/);
  });

  it("una bajada también respeta el % máximo", () => {
    const r = applyGuardrails(campaign(), [ad("a")], decision([{ type: "set_budget", daily_budget: 1000 }]));
    expect(r.actions[0].dailyBudget).toBe(8000);
  });

  it("nunca pausa el último anuncio activo ni uno con poco gasto", () => {
    const solo = applyGuardrails(campaign(), [ad("a")], decision([{ type: "pause_ad", ad_id: "a" }]));
    expect(solo.actions).toEqual([]);

    const two = [ad("a"), ad("b", { stats: stats(100, 0) })];
    const lowSpend = applyGuardrails(campaign(), two, decision([{ type: "pause_ad", ad_id: "b" }]));
    expect(lowSpend.actions).toEqual([]);

    const both = applyGuardrails(campaign(), [ad("a"), ad("b")], decision([{ type: "pause_ad", ad_id: "a" }, { type: "pause_ad", ad_id: "b" }]));
    expect(both.actions.map((a) => a.adId)).toEqual(["a"]);
  });

  it("ignora anuncios que no existen", () => {
    const r = applyGuardrails(campaign(), [ad("a"), ad("b")], decision([{ type: "pause_ad", ad_id: "inventado" }]));
    expect(r.actions).toEqual([]);
  });
});
