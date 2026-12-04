import { describe, expect, it } from "vitest";
import { normalizeProposal, type AvailableCreative, type RawProposal } from "./schema";

const creatives: AvailableCreative[] = [
  { source: "instagram_post", ref: "ig-reel", label: "Reel", isVideo: true, thumbnail_url: "t.jpg", permalink: "https://ig/p/1" },
  { source: "instagram_post", ref: "ig-foto", label: "Foto", isVideo: false, thumbnail_url: null, permalink: null },
];

function option(overrides: Partial<RawProposal["options"][number]> = {}): RawProposal["options"][number] {
  return {
    name: "WhatsApp · Promo",
    objective: "whatsapp",
    why: "Porque sí.",
    audience: { description: "Mendoza", cities: [{ name: "Mendoza", radius_km: 5 }], age_min: 10, age_max: 90, gender: "x", interests: [] },
    daily_budget: 100,
    duration_days: 200,
    ads: [{ source: "instagram_post", source_ref: "ig-reel", primary_text: "Escribinos", headline: "Promo" }],
    link_url: "",
    whatsapp_greeting: "Hola! Quiero info",
    expected_results: "20 a 40 conversaciones",
    kpi: "costo por conversación < $900",
    ...overrides,
  };
}

const ctx = { creatives, currency: "ARS", minDailyBudget: 1000, allowedObjectives: ["whatsapp", "video_views", "traffic"] as const };

describe("normalizeProposal", () => {
  it("corrige rangos (edad, radio, presupuesto mínimo, duración) y completa la pieza", () => {
    const p = normalizeProposal({ summary: " ok ", options: [option()] }, { ...ctx, allowedObjectives: [...ctx.allowedObjectives] });
    const o = p.options[0];
    expect(o.audience).toMatchObject({ age_min: 18, age_max: 65, gender: "all", cities: [{ name: "Mendoza", radius_km: 10 }] });
    expect(o.daily_budget).toBe(1000);
    expect(o.duration_days).toBe(60);
    expect(o.ads[0]).toMatchObject({ thumbnail_url: "t.jpg", permalink: "https://ig/p/1" });
    expect(p.currency).toBe("ARS");
  });

  it("descarta piezas inventadas, fotos para reproducciones y tráfico sin URL", () => {
    const p = normalizeProposal(
      {
        summary: "",
        options: [
          option({ ads: [{ source: "instagram_post", source_ref: "no-existe", primary_text: "", headline: "" }] }),
          option({ objective: "video_views", ads: [{ source: "instagram_post", source_ref: "ig-foto", primary_text: "", headline: "" }] }),
          option({ objective: "traffic", link_url: "" }),
          option({ objective: "traffic", link_url: "novarix.agency/promo" }),
        ],
      },
      { ...ctx, allowedObjectives: [...ctx.allowedObjectives] }
    );
    // solo entran las 3 primeras opciones; de esas, la de tráfico sin URL se descarta
    expect(p.options).toHaveLength(0);

    const traffic = normalizeProposal({ summary: "", options: [option({ objective: "traffic", link_url: "novarix.agency/promo", whatsapp_greeting: "x" })] }, {
      ...ctx,
      allowedObjectives: [...ctx.allowedObjectives],
    });
    expect(traffic.options[0]).toMatchObject({ link_url: "https://novarix.agency/promo", whatsapp_greeting: "" });
  });

  it("respeta los objetivos permitidos", () => {
    const p = normalizeProposal({ summary: "", options: [option()] }, { ...ctx, allowedObjectives: ["traffic"] });
    expect(p.options).toHaveLength(0);
  });
});
