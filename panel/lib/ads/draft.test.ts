import { describe, expect, it } from "vitest";
import { draftProblems, LIMITS, normalizeGoogleAi, normalizeMetaAi, totalSpendOf, type AiGoogle, type AiMeta, type GenerateRequest } from "./draft";
import { googleOperations } from "./createGoogle";

const req = (p: Partial<GenerateRequest> = {}): GenerateRequest => ({
  client_id: "00000000-0000-4000-8000-000000000001",
  platforms: "meta",
  goal: "whatsapp",
  product: "Service completo",
  budget_mode: "daily",
  budget_amount: 5000,
  start_date: "2026-12-20",
  end_date: "2027-01-18",
  locations: [{ name: "San Rafael", radius_km: 15 }],
  destination_type: "whatsapp",
  destination_url: "https://taller.com.ar",
  whatsapp: "+54 9 260 123 4567",
  notes: "",
  ...p,
});

const aiGoogle: AiGoogle = {
  name: "Búsqueda · Service",
  strategy: "s",
  kpi: "k",
  expected_results: "e",
  ad_groups: [
    {
      name: "Service",
      keywords: [
        { text: "service auto san rafael", match: "PHRASE" },
        { text: "Service Auto San Rafael!", match: "PHRASE" },
        { text: "taller mecanico", match: "RARO" },
      ],
      headlines: ["Service en San Rafael", "Este título es demasiado largo para Google Ads", "Turnos en el día", "service en san rafael", "Garantía escrita"],
      descriptions: ["Hacé el service de tu auto con turno en el día y garantía escrita.", "x".repeat(91), "Atención personalizada."],
      path1: "service auto",
      path2: "turnos!",
    },
  ],
  negative_keywords: ["gratis", "gratis", "curso"],
  sitelinks: [{ text: "Turnos", description1: "Reservá online", description2: "En el día", path: "/turnos" }],
  callouts: ["Garantía escrita", "Un texto destacado larguísimo que no entra"],
};

describe("normalizeGoogleAi: los largos se validan en código", () => {
  const d = normalizeGoogleAi(aiGoogle, req({ platforms: "google", destination_type: "website" }));
  const g = d.ad_groups[0];

  it("descarta títulos y descripciones que no entran (no los corta) y los repetidos", () => {
    expect(g.headlines.every((h) => h.length <= LIMITS.googleHeadline)).toBe(true);
    expect(g.headlines).toEqual(["Service en San Rafael", "Turnos en el día", "Garantía escrita"]);
    expect(g.descriptions.every((x) => x.length <= LIMITS.googleDescription)).toBe(true);
    expect(g.descriptions).toHaveLength(2);
  });
  it("limpia palabras clave, deduplica y corrige el tipo de concordancia", () => {
    expect(g.keywords).toEqual([
      { text: "service auto san rafael", match: "PHRASE" },
      { text: "taller mecanico", match: "PHRASE" },
    ]);
    expect(d.negative_keywords.map((k) => k.text)).toEqual(["gratis", "curso"]);
  });
  it("rutas y extensiones válidas", () => {
    expect(g.path1).toBe("service-auto");
    expect(g.path2).toBe("turnos");
    expect(d.sitelinks[0].url).toBe("https://taller.com.ar/turnos");
    expect(d.callouts).toEqual(["Garantía escrita"]);
  });
  it("queda sin problemas para crear", () => {
    expect(draftProblems(d, { today: "2026-12-17" })).toEqual([]);
  });
  it("arma la creación en Google en pausa, con presupuesto, zona y español", () => {
    const { ops } = googleOperations(d, "123-456-7890");
    const campaign = ops.find((o) => "campaignOperation" in o) as { campaignOperation: { create: Record<string, unknown> } };
    expect(campaign.campaignOperation.create.status).toBe("PAUSED");
    expect(campaign.campaignOperation.create.advertisingChannelType).toBe("SEARCH");
    const budget = ops[0] as { campaignBudgetOperation: { create: { amountMicros: string; resourceName: string } } };
    expect(budget.campaignBudgetOperation.create.amountMicros).toBe("5000000000");
    expect(budget.campaignBudgetOperation.create.resourceName).toBe("customers/1234567890/campaignBudgets/-1");
    const crit = ops.filter((o) => "campaignCriterionOperation" in o).map((o) => JSON.stringify(o));
    expect(crit.some((c) => c.includes('"proximity"') && c.includes("San Rafael") && c.includes("KILOMETERS"))).toBe(true);
    expect(crit.some((c) => c.includes("languageConstants/1003"))).toBe(true);
    expect(crit.some((c) => c.includes('"negative":true') && c.includes("gratis"))).toBe(true);
  });
});

const aiMeta: AiMeta = {
  name: "WhatsApp · Service",
  strategy: "s",
  kpi: "k",
  expected_results: "e",
  adsets: [
    {
      name: "Dueños de autos",
      age_min: 10,
      age_max: 99,
      gender: "x",
      interests: ["Automóviles", " "],
      ads: [
        {
          name: "Promo",
          variants: [
            { primary_text: "Texto A", headline: "Título A", description: "", cta: "SHOP_NOW" },
            { primary_text: "Texto B", headline: "Título B", description: "", cta: "LEARN_MORE" },
            { primary_text: "Texto C", headline: "Título C", description: "", cta: "SEND_MESSAGE" },
            { primary_text: "Texto D", headline: "Título D", description: "", cta: "LEARN_MORE" },
          ],
        },
      ],
    },
  ],
};

describe("normalizeMetaAi", () => {
  const d = normalizeMetaAi(aiMeta, req());
  it("3 variantes, edades válidas y botón de WhatsApp si el destino es WhatsApp", () => {
    const s = d.adsets[0];
    expect(s.age_min).toBe(18);
    expect(s.age_max).toBe(65);
    expect(s.gender).toBe("all");
    expect(s.interests).toEqual(["Automóviles"]);
    expect(s.ads[0].variants).toHaveLength(3);
    expect(s.ads[0].variants.every((v) => v.cta === "WHATSAPP_MESSAGE")).toBe(true);
  });
  it("no se puede crear sin creativo asignado", () => {
    expect(draftProblems(d, { today: "2026-12-17" }).join(" ")).toMatch(/falta asignarle una imagen o video/);
  });
  it("detecta palabras prohibidas de la ficha de marca", () => {
    const withCreative = { ...d, adsets: d.adsets.map((s) => ({ ...s, ads: s.ads.map((a) => ({ ...a, creative_file_id: "00000000-0000-4000-8000-000000000002" })) })) };
    expect(draftProblems(withCreative, { today: "2026-12-17" })).toEqual([]);
    expect(draftProblems(withCreative, { today: "2026-12-17", bannedWords: ["título"] }).join(" ")).toMatch(/palabras prohibidas por la marca: título/);
  });
});

describe("totalSpendOf (confirmación de Activar)", () => {
  it("diario x días restantes, o el total", () => {
    const d = normalizeMetaAi(aiMeta, req());
    expect(totalSpendOf(d)).toBe(5000 * 30);
    expect(totalSpendOf(d, "2027-01-09")).toBe(5000 * 10);
    expect(totalSpendOf({ ...d, budget: { mode: "total", amount: 90000 } })).toBe(90000);
    expect(totalSpendOf({ ...d, end_date: null })).toBeNull();
  });
});
