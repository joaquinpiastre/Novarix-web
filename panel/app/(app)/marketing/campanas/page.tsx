import Link from "next/link";
import { Bot, Plus } from "lucide-react";
import { requirePermission } from "@/lib/auth/requirePermission";
import { query } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { AD_OBJECTIVE_LABELS, AD_RESULT_LABELS, AD_STATUS_LABELS, AD_STATUS_TONE as STATUS_TONE, formatMoney, type AdCampaignStatus, type AdObjective, type CampaignStats } from "@/lib/ads/schema";

import { formatDate } from "@/lib/utils/dates";

export const dynamic = "force-dynamic";

interface Row {
  id: string;
  name: string;
  client_id: string;
  client_name: string;
  objective: AdObjective;
  status: AdCampaignStatus;
  currency: string;
  daily_budget: number;
  autopilot: boolean;
  stats: CampaignStats | null;
  created_at: string;
  last_error: string | null;
}

export default async function AdCampaignsPage({ searchParams }: { searchParams: { cliente?: string } }) {
  await requirePermission("ads.manage");
  const clientFilter = searchParams.cliente && /^[0-9a-f-]{36}$/i.test(searchParams.cliente) ? searchParams.cliente : null;
  const rows = await query<Row>(
    `select a.id, a.name, a.client_id, c.name as client_name, a.objective, a.status, a.currency,
            a.daily_budget::float8 as daily_budget, a.autopilot, a.stats, a.created_at::text, a.last_error
     from ad_campaigns a join clients c on c.id = a.client_id
     where ($1::uuid is null or a.client_id = $1)
     order by case a.status when 'review' then 0 when 'failed' then 1 when 'creating' then 2 when 'active' then 3 else 4 end, a.created_at desc
     limit 200`,
    [clientFilter]
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Campañas con IA</h1>
          <p className="text-sm text-text-muted">
            La IA arma la campaña en Meta, vos la activás y después la maneja sola dentro de los topes que pongas.
          </p>
        </div>
        <Link
          href={clientFilter ? `/marketing/campanas/nueva?cliente=${clientFilter}` : "/marketing/campanas/nueva"}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90"
        >
          <Plus className="h-4 w-4" /> Nueva campaña
        </Link>
      </div>

      {rows.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12 text-center">
          <Bot className="h-10 w-10 text-accent" />
          <p className="max-w-md text-sm text-text-muted">
            Todavía no hay campañas. Elegí un cliente, decile a la IA qué querés lograr (o qué video promocionar) y te propone opciones listas para crear.
          </p>
          <Link href="/marketing/campanas/nueva" className="text-sm font-medium text-accent hover:underline">
            Armar la primera campaña
          </Link>
        </Card>
      ) : (
        <div className="grid gap-3">
          {rows.map((r) => {
            const s = r.stats;
            const result = AD_RESULT_LABELS[r.objective];
            return (
              <Link key={r.id} href={`/marketing/campanas/${r.id}`} className="block">
                <Card className="flex flex-col gap-3 transition-colors hover:border-accent/50 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={STATUS_TONE[r.status]}>{AD_STATUS_LABELS[r.status]}</Badge>
                      {r.autopilot && r.status === "active" && <Badge tone="accent">Piloto automático</Badge>}
                      <span className="text-xs text-text-muted">{r.client_name}</span>
                    </div>
                    <p className="mt-1 truncate font-medium text-text-primary">{r.name}</p>
                    <p className="text-xs text-text-muted">
                      {AD_OBJECTIVE_LABELS[r.objective]} · {formatMoney(r.daily_budget, r.currency)}/día · creada el {formatDate(r.created_at)}
                    </p>
                    {r.status === "failed" && r.last_error && <p className="mt-1 line-clamp-2 text-xs text-danger">{r.last_error}</p>}
                  </div>
                  {s && (s.spend > 0 || s.results > 0) && (
                    <div className="grid shrink-0 grid-cols-3 gap-4 text-right text-sm">
                      <div>
                        <p className="text-xs text-text-muted">Gastado</p>
                        <p className="font-medium text-text-primary">{formatMoney(s.spend, r.currency)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-text-muted capitalize">{result.many.split(" ")[0]}</p>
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
