import { describe, expect, it, vi } from "vitest";
import { deltaPct, previousRange, sumMetrics } from "./types";
import { normalizeMetaRow } from "./meta";
import { microsToAmount, amountToMicros, normalizeGoogleMetrics } from "./google";
import { cached, invalidate } from "./cache";
import { withRetry } from "./retry";
import { computeAdsAlerts } from "@/lib/ads/optimizer/alerts";
import type { AccountSnapshot } from "@/lib/ads/optimizer/collect";
import { emptyWindows } from "@/lib/ads/optimizer/rules";

vi.mock("@/lib/db", () => ({ query: vi.fn(), queryOne: vi.fn() }));

describe("normalización Meta / Google", () => {
  it("Meta: no suma dos veces la misma compra y cuenta conversaciones", () => {
    const m = normalizeMetaRow({
      spend: "1000",
      impressions: "10000",
      reach: "4000",
      clicks: "300",
      inline_link_clicks: "200",
      frequency: "2.5",
      actions: [
        { action_type: "offsite_conversion.fb_pixel_purchase", value: "4" },
        { action_type: "purchase", value: "4" },
        { action_type: "onsite_conversion.messaging_conversation_started_7d", value: "10" },
      ],
      action_values: [{ action_type: "purchase", value: "8000" }],
    });
    expect(m.conversions).toBe(4);
    expect(m.messages).toBe(10);
    expect(m.clicks).toBe(200);
    expect(m.ctr).toBe(2);
    expect(m.cpa).toBe(250);
    expect(m.roas).toBe(8);
  });

  it("Google: micros a moneda y de vuelta", () => {
    expect(microsToAmount("5000000000")).toBe(5000);
    expect(amountToMicros(1234.56)).toBe("1234560000");
    const g = normalizeGoogleMetrics({ costMicros: "2000000000", impressions: "1000", clicks: "50", conversions: 4.5, conversionsValue: 9000 });
    expect(g.spend).toBe(2000);
    expect(g.cpc).toBe(40);
    expect(g.reach).toBeNull();
  });

  it("suma de plataformas recalcula los ratios y el período anterior es contiguo", () => {
    const s = sumMetrics([normalizeGoogleMetrics({ costMicros: "1000000000", impressions: "1000", clicks: "10" }), normalizeMetaRow({ spend: "1000", impressions: "1000", inline_link_clicks: "30" })]);
    expect(s.spend).toBe(2000);
    expect(s.ctr).toBe(2);
    expect(previousRange("2026-12-01", "2026-12-07")).toEqual({ prevFrom: "2026-11-24", prevTo: "2026-11-30" });
    expect(deltaPct(150, 100)).toBe(50);
    expect(deltaPct(1, 0)).toBeNull();
  });
});

describe("caché y reintentos", () => {
  it("cachea y deduplica pedidos simultáneos; invalidate limpia por prefijo", async () => {
    const fn = vi.fn(async () => Math.random());
    const [a, b] = await Promise.all([cached("ads:t1:x", fn), cached("ads:t1:x", fn)]);
    expect(a).toBe(b);
    expect(fn).toHaveBeenCalledTimes(1);
    invalidate("ads:t1:");
    await cached("ads:t1:x", fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("reintenta solo los errores pasajeros", async () => {
    let n = 0;
    const res = await withRetry(
      async () => {
        if (++n < 3) throw new Error("limit");
        return "ok";
      },
      { isTransient: () => true, sleep: async () => undefined }
    );
    expect(res).toBe("ok");
    await expect(withRetry(async () => Promise.reject(new Error("fatal")), { isTransient: () => false, sleep: async () => undefined })).rejects.toThrow("fatal");
  });
});

describe("alertas de pauta", () => {
  const snap = (p: Partial<AccountSnapshot>): AccountSnapshot => ({
    account: { id: "acc1", client_id: "c", platform: "meta", external_id: "1", name: "Cuenta", currency: "ARS", timezone: null, access: "client_connection", meta_asset_id: null, meta_page_id: null, meta_page_name: null, meta_instagram_id: null, status: "ok", last_error: null, last_checked_at: null },
    currency: "ARS",
    ads: [],
    budgets: [],
    searchTerms: [],
    totals: emptyWindows(),
    daily: [],
    monthSpend: 0,
    rejections: [],
    ...p,
  });

  it("gasto anormal, rechazos y presupuesto mensual casi agotado", () => {
    const alerts = computeAdsAlerts({
      snapshots: [
        snap({
          daily: [1000, 1000, 1000, 1000, 1000, 1000, 1000, 3500].map((spend, i) => ({ date: `2026-12-0${i + 1}`, spend, results: 1 })),
          rejections: [{ id: "ad9", name: "Promo", campaignName: "Ventas", reason: "Contenido engañoso" }],
        }),
      ],
      monthlyBudget: 100000,
      monthSpend: 90000,
      currency: "ARS",
    });
    expect(alerts.map((a) => a.kind)).toEqual(["ads_spend_anomaly:acc1", "ads_rejected:ad9", "ads_monthly_budget"]);
    expect(alerts[1].message).toContain("Contenido engañoso");
  });
});
