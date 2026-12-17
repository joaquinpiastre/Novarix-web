import "server-only";
import type { AdAccountRow } from "@/lib/adplatforms/accounts";
import { applyAdChange } from "@/lib/adplatforms/changes";
import { amountToMicros, campaignResource, digits, googleMutate } from "@/lib/adplatforms/google";
import { setExternal, setProgress, type V2CampaignRow } from "./campaigns";
import { dailyBudgetOf, normalizeUrl, type GoogleDraft } from "./draft";

// Crea en Google Ads la campaña de Búsqueda del borrador, en UNA sola
// operación (googleAds:mutate es atómico: o se crea todo o nada, así un error
// no deja campañas a medio armar). Usa nombres temporales (-1, -2...) para
// enlazar presupuesto -> campaña -> grupos -> anuncios/palabras clave.
// La campaña queda EN PAUSA (status PAUSED) hasta que un admin la active.
//
// Fechas: no se mandan a Google; la revisión diaria del panel pausa la
// campaña al pasar la fecha de fin o el presupuesto total.

/** Español (constante de idioma de Google Ads). */
const SPANISH = "languageConstants/1003";

type Op = Record<string, unknown>;

export function googleOperations(d: GoogleDraft, customerId: string, opts: { suffix?: string } = {}): { ops: Op[]; campaignTemp: string } {
  const cid = digits(customerId);
  let temp = 0;
  const next = (kind: string) => `customers/${cid}/${kind}/${--temp}`;
  const ops: Op[] = [];
  const finalUrl = normalizeUrl(d.final_url);
  const name = `${d.name}${opts.suffix ?? ""}`.slice(0, 250);

  const budget = next("campaignBudgets");
  ops.push({
    campaignBudgetOperation: {
      create: {
        resourceName: budget,
        name: `${name} · presupuesto`,
        amountMicros: amountToMicros(dailyBudgetOf(d)),
        deliveryMethod: "STANDARD",
        explicitlyShared: false,
      },
    },
  });

  const campaign = next("campaigns");
  ops.push({
    campaignOperation: {
      create: {
        resourceName: campaign,
        name,
        status: "PAUSED",
        advertisingChannelType: "SEARCH",
        campaignBudget: budget,
        networkSettings: { targetGoogleSearch: true, targetSearchNetwork: true, targetContentNetwork: false, targetPartnerSearchNetwork: false },
        containsEuPoliticalAdvertising: "DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING",
        ...(d.bidding === "maximize_conversions" ? { maximizeConversions: {} } : { targetSpend: {} }),
      },
    },
  });

  // Zona: ciudad + radio.
  for (const loc of d.locations) {
    ops.push({
      campaignCriterionOperation: {
        create: {
          campaign,
          proximity: { address: { cityName: loc.name, countryCode: "AR" }, radius: loc.radius_km, radiusUnits: "KILOMETERS" },
        },
      },
    });
  }
  ops.push({ campaignCriterionOperation: { create: { campaign, language: { languageConstant: SPANISH } } } });

  for (const kw of d.negative_keywords) {
    ops.push({ campaignCriterionOperation: { create: { campaign, negative: true, keyword: { text: kw.text, matchType: kw.match } } } });
  }

  for (const g of d.ad_groups) {
    const group = next("adGroups");
    ops.push({ adGroupOperation: { create: { resourceName: group, campaign, name: g.name.slice(0, 250), status: "ENABLED", type: "SEARCH_STANDARD" } } });
    for (const kw of g.keywords) {
      ops.push({ adGroupCriterionOperation: { create: { adGroup: group, status: "ENABLED", keyword: { text: kw.text, matchType: kw.match } } } });
    }
    ops.push({
      adGroupAdOperation: {
        create: {
          adGroup: group,
          status: "ENABLED",
          ad: {
            finalUrls: [finalUrl],
            responsiveSearchAd: {
              headlines: g.headlines.map((text) => ({ text })),
              descriptions: g.descriptions.map((text) => ({ text })),
              ...(g.path1 ? { path1: g.path1 } : {}),
              ...(g.path1 && g.path2 ? { path2: g.path2 } : {}),
            },
          },
        },
      },
    });
  }

  // Extensiones (recursos): vínculos a otras páginas y textos destacados.
  for (const s of d.sitelinks) {
    const asset = next("assets");
    ops.push({
      assetOperation: {
        create: {
          resourceName: asset,
          finalUrls: [normalizeUrl(s.url) || finalUrl],
          sitelinkAsset: {
            linkText: s.text,
            ...(s.description1 && s.description2 ? { description1: s.description1, description2: s.description2 } : {}),
          },
        },
      },
    });
    ops.push({ campaignAssetOperation: { create: { campaign, asset, fieldType: "SITELINK" } } });
  }
  for (const text of d.callouts) {
    const asset = next("assets");
    ops.push({ assetOperation: { create: { resourceName: asset, calloutAsset: { calloutText: text } } } });
    ops.push({ campaignAssetOperation: { create: { campaign, asset, fieldType: "CALLOUT" } } });
  }

  return { ops, campaignTemp: campaign };
}

export async function buildGoogleCampaign(c: V2CampaignRow, account: AdAccountRow, actorId: string | null): Promise<{ ads: number }> {
  const d = c.draft as GoogleDraft;
  if (c.external.campaign_id) return { ads: d.ad_groups.length };
  await setProgress(c.id, "Creando la campaña en Google Ads");
  const { ops } = googleOperations(d, account.external_id);
  const res = await applyAdChange(
    {
      actorId,
      account,
      action: "create_campaign",
      entityType: "campaign",
      entityId: "nueva",
      entityName: d.name,
      after: { status: "PAUSED", daily_budget: dailyBudgetOf(d), ad_groups: d.ad_groups.length, operations: ops.length },
      source: "build",
    },
    () => googleMutate(account.external_id, ops)
  );
  // La respuesta trae los resourceName reales en el mismo orden.
  const responses = res.mutateOperationResponses ?? [];
  const campaignRes = responses.map((r) => r.campaignResult?.resourceName).find(Boolean);
  const budgetRes = responses.map((r) => r.campaignBudgetResult?.resourceName).find(Boolean);
  if (!campaignRes) throw new Error("Google no devolvió la campaña creada.");
  const campaignId = campaignRes.split("/").pop()!;
  await setExternal(c.id, "campaign_id", campaignId);
  await setExternal(c.id, "campaign_resource", campaignResource(account.external_id, campaignId));
  if (budgetRes) await setExternal(c.id, "budget_resource", budgetRes);
  return { ads: d.ad_groups.length };
}
