import Link from "next/link";
import { Bot, Inbox, Megaphone, Plus } from "lucide-react";
import { requirePermission } from "@/lib/auth/requirePermission";
import { can } from "@/lib/auth/permissions";
import { query } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { AD_RESULT_LABELS, formatMoney, type CampaignStats } from "@/lib/ads/schema";
import { ANY_OBJECTIVE_LABELS } from "@/lib/ads/draft";
import { V2_STATUS_LABELS, V2_STATUS_TONE } from "@/lib/ads/statusLabels";
import { PLATFORM_LABELS } from "@/lib/adplatforms/types";
import { isGlobalKillOn } from "@/lib/ads/optimizer/settings";
import { formatDate } from "@/lib/utils/dates";
import { GlobalKillSwitch } from "./GlobalKillSwitch";

export const dynamic = "force-dynamic";

interface Row {
  id: string;
  name: string;
  client_id: string;
  client_name: string;
  platform: "meta" | "google";
  objective: string;
  status: string;
  currency: string;
  daily_budget: number;
  stats: CampaignStats | null;
  created_at: string;
  last_error: string | null;
  is_v2: boolean;
}

export default async function AdCampaignsPage({ searchParams }: { searchParams: { cliente?: string } }) {
  const { userId, profile } = await requirePermission("ads.manage");
  const all = can(profile, "clients.manage");
  const clientFilter = searchParams.cliente && /^[0-9a-f-]{36}$/i.test(searchParams.cliente) ? searchParams.cliente : null;
  const [rows, pendingRecs, killOn] = await Promise.all([
    query<Row>(
      `select a.id, a.name, a.client_id, c.name as client_name, a.platform, a.objective, a.status, a.currency,
              a.daily_budget::float8 as daily_budget, a.stats, a.created_at::text, a.last_error, (a.draft is not null) as is_v2
       from ad_campaigns a join clients c on c.id = a.client_id
       where ($1::uuid is null or a.client_id = $1)
         and ($2::boolean or exists (select 1 from client_team t where t.client_id = a.client_id and t.profile_id = $3))
       order by case a.status when 'review' then 0 when 'failed' then 1 when 'draft' then 2 when 'creating' then 3 when 'active' then 4 else 5 end, a.created_at desc
       limit 200`,
      [clientFilter, all, userId]
    ),
    query<{ n: number }>(
      `select count(*)::int as n from ad_recommendations r
       where r.status = 'pending' and ($1::boolean or exists (select 1 from client_team t where t.client_id = r.client_id and t.profile_id = $2))`,
      [all, userId]
    ),
    isGlobalKillOn(),
  ]);
  const recs = pendingRecs[0]?.n ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Campañas</h1>
          <p className="text-sm text-text-muted">
            Meta Ads y Google Ads. La IA arma la campaña, el equipo la revisa y la crea en pausa, y un admin la activa. Las métricas se consultan en vivo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/marketing/campanas/recomendaciones"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface-hover"
          >
            <Inbox className="h-4 w-4" /> Recomendaciones {recs > 0 && <Badge tone="warning">{recs}</Badge>}
          </Link>
          <Link
            href={clientFilter ? `/marketing/campanas/promocionar?cliente=${clientFilter}` : "/marketing/campanas/promocionar"}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface-hover"
          >
            <Megaphone className="h-4 w-4" /> Promocionar publicación
          </Link>
          <Link
            href={clientFilter ? `/marketing/campanas/nueva?cliente=${clientFilter}` : "/marketing/campanas/nueva"}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Nueva campaña con IA
          </Link>
        </div>
      </div>

      <GlobalKillSwitch on={killOn} canTurnOff={can(profile, "ads.autopilot")} />

      {rows.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12 text-center">
          <Bot className="h-10 w-10 text-accent" />
          <p className="max-w-md text-sm text-text-muted">
            Todavía no hay campañas. Elegí un cliente, contale a la IA el objetivo y el presupuesto, y te arma la campaña completa para Meta o Google.
          </p>
          <Link href="/marketing/campanas/nueva" className="text-sm font-medium text-accent hover:underline">
            Armar la primera campaña
          </Link>
        </Card>
      ) : (
        <div className="grid gap-3">
          {rows.map((r) => {
            const s = r.stats;
            const result = AD_RESULT_LABELS[r.objective as keyof typeof AD_RESULT_LABELS];
            return (
              <Link key={r.id} href={`/marketing/campanas/${r.id}`} className="block">
                <Card className="flex flex-col gap-3 transition-colors hover:border-accent/50 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={V2_STATUS_TONE[r.status] ?? "neutral"}>{V2_STATUS_LABELS[r.status] ?? r.status}</Badge>
                      <Badge tone="accent">{PLATFORM_LABELS[r.platform]}</Badge>
                      <span className="text-xs text-text-muted">{r.client_name}</span>
                    </div>
                    <p className="mt-1 truncate font-medium text-text-primary">{r.name}</p>
                    <p className="text-xs text-text-muted">
                      {ANY_OBJECTIVE_LABELS[r.objective] ?? r.objective} · {formatMoney(r.daily_budget, r.currency)}/día · creada el {formatDate(r.created_at)}
                    </p>
                    {r.status === "failed" && r.last_error && <p className="mt-1 line-clamp-2 text-xs text-danger">{r.last_error}</p>}
                  </div>
                  {!r.is_v2 && s && result && (s.spend > 0 || s.results > 0) && (
                    <div className="grid shrink-0 grid-cols-3 gap-4 text-right text-sm">
                      <div>
                        <p className="text-xs text-text-muted">Gastado</p>
                        <p className="font-medium text-text-primary">{formatMoney(s.spend, r.currency)}</p>
                      </div>
                      <div>
                        <p className="text-xs capitalize text-text-muted">{result.many.split(" ")[0]}</p>
                        <p className="font-medium text-text-primary">{s.results}</p>
                      </div>
                      <div>
                        <p className="text-xs text-text-muted">Costo c/u</p>
                        <p className="font-medium text-text-primary">{s.cost_per_result ? formatMoney(s.cost_per_result, r.currency) : "—"}</p>
                      </div>
                    </div>
                  )}
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
