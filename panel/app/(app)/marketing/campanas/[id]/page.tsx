import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth/requirePermission";
import { query, queryOne } from "@/lib/db";
import type { AdCampaignStatus, AdObjective, AdSource, CampaignStats, ProposalOption } from "@/lib/ads/schema";
import { CampaignDetail, type DetailAd, type DetailCampaign, type DetailEvent, type DailyPoint } from "./CampaignDetail";

export const dynamic = "force-dynamic";

export default async function AdCampaignPage({ params }: { params: { id: string } }) {
  await requirePermission("ads.manage");
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();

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
