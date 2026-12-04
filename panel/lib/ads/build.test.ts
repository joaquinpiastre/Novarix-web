import { beforeEach, describe, expect, it, vi } from "vitest";

// Creacion en Meta con la Marketing API simulada. Los parametros siguen la
// documentacion de v26/v27 (ver comentarios en build.ts).

const queryMock = vi.fn();
const metaGetMock = vi.fn();
const metaPostMock = vi.fn();
const getAdCampaignMock = vi.fn();
const getAdsMock = vi.fn();
const logEventMock = vi.fn();

vi.mock("@/lib/db", () => ({ query: (...a: unknown[]) => queryMock(...a), queryOne: vi.fn() }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn(async () => undefined) }));
vi.mock("@/lib/storage/s3", () => ({ getSignedInlineUrl: vi.fn() }));
vi.mock("@/lib/meta/client", () => {
  class MetaApiError extends Error {
    constructor(
      message: string,
      public code?: number,
      public subcode?: number
    ) {
      super(message);
    }
  }
  return { metaGet: (...a: unknown[]) => metaGetMock(...a), MetaApiError, GRAPH_BASE: "https://graph" };
});
vi.mock("./graph", async (orig) => ({ ...(await orig<typeof import("./graph")>()), metaPost: (...a: unknown[]) => metaPostMock(...a) }));
vi.mock("./manage", () => ({
  getAdCampaign: (...a: unknown[]) => getAdCampaignMock(...a),
  getAds: (...a: unknown[]) => getAdsMock(...a),
  logEvent: (...a: unknown[]) => logEventMock(...a),
}));
vi.mock("./setup", () => ({
  loadAdSetup: async () => ({
    setup: {
      clientId: "cl1",
      token: "TOKEN",
      adAccount: { assetId: "as1", id: "123", name: "Cuenta", currency: "ARS", status: 1, timezone: null },
      page: { id: "PAGE", name: "Pagina" },
      instagram: { id: "IG", username: "centro" },
      canManageAds: true,
      minDailyBudget: 1000,
    },
  }),
}));

const { buildInMeta, buildTargeting } = await import("./build");

const spec = {
  name: "WhatsApp · Promo",
  objective: "whatsapp",
  audience: { description: "", cities: [{ name: "Mendoza", radius_km: 10 }], age_min: 25, age_max: 55, gender: "all", interests: [] as string[] },
  ads: [],
  whatsapp_greeting: "Hola! Quiero info",
  link_url: "",
  kpi: "",
  expected_results: "",
};

const campaign = (over: Record<string, unknown> = {}) => ({
  id: "ad1",
  client_id: "cl1",
  campaign_id: "legacy1",
  name: "WhatsApp · Promo",
  objective: "whatsapp",
  status: "creating",
  spec,
  currency: "ARS",
  daily_budget: 5000,
  end_date: "2026-12-20",
  meta_campaign_id: null,
  meta_adset_id: null,
  created_by: "u1",
  ...over,
});

const ad = { id: "row1", position: 0, source: "instagram_post", source_ref: "MEDIA1", headline: "Promo", primary_text: "x", meta_ad_id: null, meta_creative_id: null };

function posted(pathEnd: string) {
  return metaPostMock.mock.calls.filter(([p]) => String(p).endsWith(pathEnd)).map(([, , params]) => params as Record<string, unknown>);
}

beforeEach(() => {
  queryMock.mockReset().mockResolvedValue([]);
  metaGetMock.mockReset().mockImplementation(async (path: string, _t: string, params: Record<string, string>) => {
    if (path === "search" && params.type === "adgeolocation") return { data: [{ key: "1001", name: "Mendoza", type: "city" }] };
    if (path === "search") return { data: [{ id: "6003", name: "Decoración" }] };
    return {};
  });
  metaPostMock.mockReset().mockImplementation(async (path: string) => ({ id: `id-${String(path).split("/").pop()}` }));
  getAdCampaignMock.mockReset();
  getAdsMock.mockReset().mockResolvedValue([{ ...ad }]);
  logEventMock.mockReset();
});

describe("buildTargeting", () => {
  it("público abierto: Advantage+ con edad sugerida (age_max fijo en 65, age_min hasta 25)", async () => {
    const { targeting } = await buildTargeting({ ...spec, audience: { ...spec.audience, age_min: 30 } } as never, "T");
    expect(targeting).toMatchObject({
      geo_locations: { cities: [{ key: "1001", radius: 17, distance_unit: "kilometer" }] },
      targeting_automation: { advantage_audience: 1 },
      age_min: 25,
      age_max: 65,
      age_range: [30, 55],
    });
  });

  it("con intereses o género: público estricto (advantage_audience 0)", async () => {
    const { targeting } = await buildTargeting({ ...spec, audience: { ...spec.audience, gender: "women", interests: ["decoración"] } } as never, "T");
    expect(targeting).toMatchObject({
      targeting_automation: { advantage_audience: 0 },
      age_min: 25,
      age_max: 55,
      genders: [2],
      flexible_spec: [{ interests: [{ id: "6003", name: "Decoración" }] }],
    });
  });
});

describe("buildInMeta", () => {
  it("crea campaña en PAUSA, conjunto con presupuesto en centavos y el anuncio; queda lista para activar", async () => {
    getAdCampaignMock.mockResolvedValue(campaign());
    await buildInMeta("ad1");

    expect(posted("/campaigns")[0]).toMatchObject({
      objective: "OUTCOME_ENGAGEMENT",
      status: "PAUSED",
      special_ad_categories: [],
      is_adset_budget_sharing_enabled: false,
    });
    expect(posted("/adsets")[0]).toMatchObject({
      campaign_id: "id-campaigns",
      daily_budget: 500000,
      destination_type: "WHATSAPP",
      optimization_goal: "CONVERSATIONS",
      bid_strategy: "LOWEST_COST_WITHOUT_CAP",
      promoted_object: { page_id: "PAGE" },
      end_time: "2026-12-20T23:59:00-0300",
    });
    const creative = posted("/adcreatives")[0];
    expect(creative).toMatchObject({ object_id: "PAGE", instagram_user_id: "IG", source_instagram_media_id: "MEDIA1" });
    expect(creative).not.toHaveProperty("instagram_actor_id");
    expect(creative.call_to_action).toMatchObject({ type: "WHATSAPP_MESSAGE", value: { app_destination: "WHATSAPP" } });
    expect(posted("/ads")[0]).toMatchObject({ adset_id: "id-adsets", creative: { creative_id: "id-adcreatives" } });

    const final = queryMock.mock.calls.find(([sql]) => String(sql).includes("status = 'review'"));
    expect(final).toBeTruthy();
    // nunca la activa: no hay ningun POST al id de la campaña
    expect(metaPostMock.mock.calls.some(([path]) => path === "id-campaigns")).toBe(false);
  });

  it("un reintento sigue desde donde quedó, sin duplicar la campaña ni el conjunto", async () => {
    getAdCampaignMock.mockResolvedValue(campaign({ meta_campaign_id: "C1", meta_adset_id: "S1" }));
    await buildInMeta("ad1");
    expect(posted("/campaigns")).toHaveLength(0);
    expect(posted("/adsets")).toHaveLength(0);
    expect(posted("/ads")[0]).toMatchObject({ adset_id: "S1" });
  });

  it("si Meta rechaza el saludo de WhatsApp, crea el anuncio sin él y lo anota", async () => {
    getAdCampaignMock.mockResolvedValue(campaign({ meta_campaign_id: "C1", meta_adset_id: "S1" }));
    const { MetaWriteError } = await import("./graph");
    let first = true;
    metaPostMock.mockImplementation(async (path: string, _t: string, params: Record<string, unknown>) => {
      if (String(path).endsWith("/adcreatives") && first && params.page_welcome_message) {
        first = false;
        throw new MetaWriteError("Invalid parameter", 100);
      }
      return { id: `id-${String(path).split("/").pop()}` };
    });
    await buildInMeta("ad1");
    expect(posted("/adcreatives")).toHaveLength(2);
    expect(posted("/ads")).toHaveLength(1);
    expect(logEventMock.mock.calls.some(([, kind, msg]) => kind === "note" && /WhatsApp/.test(String(msg)))).toBe(true);
  });

  it("si falla, queda con error y el paso en el que falló", async () => {
    getAdCampaignMock.mockResolvedValue(campaign());
    const { MetaWriteError } = await import("./graph");
    metaPostMock.mockRejectedValueOnce(new MetaWriteError("Permissions error", 200));
    await buildInMeta("ad1");
    const failed = queryMock.mock.calls.find(([sql]) => String(sql).includes("status = 'failed'"));
    expect(failed?.[1]).toEqual(["ad1", "Creando la campaña", expect.stringMatching(/permiso/i)]);
  });
});
