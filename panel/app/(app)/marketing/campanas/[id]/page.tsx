import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth/requirePermission";
import { requireClientAccess } from "@/lib/auth/requireClientAccess";
import { can } from "@/lib/auth/permissions";
import { getV2Campaign } from "@/lib/ads/campaigns";
import { V2Campaign, type V2Event } from "./V2Campaign";
import { query, queryOne } from "@/lib/db";
import type { AdCampaignStatus, AdObjective, AdSource, CampaignStats, ProposalOption } from "@/lib/ads/schema";
import { CampaignDetail, type DetailAd, type DetailCampaign, type DetailEvent, type DailyPoint } from "./CampaignDetail";

export const dynamic = "force-dynamic";

export default async function AdCampaignPage({ params }: { params: { id: string } }) {
  const { profile } = await requirePermission("ads.manage");
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();

  // Campañas nuevas (Meta o Google, con borrador editable).
  const v2 = await getV2Campaign(params.id);
  if (v2) {
    await requireClientAccess(v2.client_id);
    const [client, account, events, brand] = await Promise.all([
      queryOne<{ name: string }>("select name from clients where id = $1", [v2.client_id]),
      v2.ad_account_id ? queryOne<{ name: string | null }>("select name from ad_accounts where id = $1", [v2.ad_account_id]) : Promise.resolve(null),
      query<V2Event>(
        `select e.id, e.kind, e.message, e.created_at::text, p.full_name as actor_name
         from ad_campaign_events e left join profiles p on p.id = e.actor_id
         where e.ad_campaign_id = $1 order by e.created_at desc limit 100`,
        [v2.id]
      ),
      queryOne<{ banned_words: string[] | null }>("select banned_words from brand_kits where client_id = $1", [v2.client_id]),
    ]);
    return (
      <div className="flex flex-col gap-6">
        <Link href="/marketing/campanas" className="flex items-center gap-1 text-sm text-text-muted hover:text-text-primary">
          <ArrowLeft className="h-4 w-4" /> Campañas
        </Link>
        <V2Campaign
          key={v2.status}
          campaign={{
            id: v2.id,
            client_id: v2.client_id,
            client_name: client?.name ?? "",
            platform: v2.platform,
            status: v2.status,
            draft: v2.draft,
            currency: v2.currency,
            progress: v2.progress,
            last_error: v2.last_error,
            account_name: account?.name ?? null,
            external_campaign_id: v2.external.campaign_id ?? null,
          }}
          events={events}
          bannedWords={brand?.banned_words ?? []}
          canActivate={can(profile, "ads.activate")}
        />
      </div>
    );
  }

  const c = await queryOne<{
    id: string;
    client_id: string;
    client_name: string;
    name: string;
    objective: AdObjective;
    status: AdCampaignStatus;
    spec: ProposalOption;
    currency: string;
    daily_budget: number;
    end_date: string | null;
    total_budget: number | null;
    autopilot: boolean;
    max_daily_budget: number;
    max_change_pct: number;
    meta_campaign_id: string | null;
    ad_account_id: string | null;
    progress: string | null;
    last_error: string | null;
    stats: CampaignStats | null;
    stats_updated_at: string | null;
    last_optimized_at: string | null;
    activated_at: string | null;
    created_at: string;
  }>(
    `select a.id, a.client_id, c.name as client_name, a.name, a.objective, a.status, a.spec, a.currency,
            a.daily_budget::float8 as daily_budget, a.end_date::text, a.total_budget::float8 as total_budget,
            a.autopilot, a.max_daily_budget::float8 as max_daily_budget, a.max_change_pct,
            a.meta_campaign_id, m.external_id as ad_account_id, a.progress, a.last_error, a.stats,
            a.stats_updated_at::text, a.last_optimized_at::text, a.activated_at::text, a.created_at::text
     from ad_campaigns a join clients c on c.id = a.client_id
     left join meta_assets m on m.id = a.ad_account_asset_id
     where a.id = $1`,
    [params.id]
  );
  if (!c) notFound();
  await requireClientAccess(c.client_id);

  const [ads, events, daily] = await Promise.all([
    query<DetailAd & { source: AdSource }>(
      `select id, position, source, source_ref, label, primary_text, headline, status, stats, meta_ad_id
       from ad_campaign_ads where ad_campaign_id = $1 order by position`,
      [c.id]
    ),
    query<DetailEvent>(
      `select e.id, e.kind, e.message, e.details, e.created_at::text, p.full_name as actor_name
       from ad_campaign_events e left join profiles p on p.id = e.actor_id
       where e.ad_campaign_id = $1 order by e.created_at desc limit 100`,
      [c.id]
    ),
    c.meta_campaign_id
      ? query<DailyPoint>(
          `select date::text, sum(spend)::float8 as spend, sum(clicks)::float8 as clicks, sum(impressions)::float8 as impressions,
                  sum(messaging_conversations)::float8 as conversations
           from meta_insights_daily where client_id = $1 and campaign_id = $2
           group by date order by date`,
          [c.client_id, c.meta_campaign_id]
        )
      : Promise.resolve([] as DailyPoint[]),
  ]);

  // Miniaturas de las piezas (las de Instagram estan en social_posts; el resto, en la propuesta).
  const specAds = c.spec.ads ?? [];
  const detailAds: DetailAd[] = ads.map((a) => {
    const fromSpec = specAds.find((s) => s.source === a.source && s.source_ref === a.source_ref);
    return { ...a, thumbnail_url: fromSpec?.thumbnail_url ?? null, permalink: fromSpec?.permalink ?? null };
  });

  const campaign: DetailCampaign = { ...c };

  return (
    <div className="flex flex-col gap-6">
      <Link href="/marketing/campanas" className="flex items-center gap-1 text-sm text-text-muted hover:text-text-primary">
        <ArrowLeft className="h-4 w-4" /> Campañas
      </Link>
      <CampaignDetail campaign={campaign} ads={detailAds} events={events} daily={daily} />
    </div>
  );
}
