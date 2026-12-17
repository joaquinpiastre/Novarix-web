import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth/requirePermission";
import { can } from "@/lib/auth/permissions";
import { query } from "@/lib/db";
import { Card, CardTitle } from "@/components/ui/Card";
import { REC_COLUMNS, type RecommendationRow } from "@/lib/ads/optimizer/apply";
import { RecItem } from "../../../clients/[id]/_ads/AdsRecommendations";

export const dynamic = "force-dynamic";

// Bandeja de recomendaciones de todos los clientes (marketing: solo los suyos).
export default async function RecommendationsInboxPage() {
  const { userId, profile } = await requirePermission("ads.manage");
  const all = can(profile, "clients.manage");
  const rows = await query<RecommendationRow & { client_name: string; currency: string | null }>(
    `select ${REC_COLUMNS.split(",").map((c) => `r.${c.trim()}`).join(", ")}, c.name as client_name, acc.currency
     from ad_recommendations r
     join clients c on c.id = r.client_id
     left join ad_accounts acc on acc.id = r.ad_account_id
     where r.status = 'pending'
       and ($1::boolean or exists (select 1 from client_team t where t.client_id = r.client_id and t.profile_id = $2))
     order by c.name, r.source desc, r.created_at desc
     limit 300`,
    [all, userId]
  );
  const byClient = new Map<string, { name: string; rows: typeof rows }>();
  for (const r of rows) {
    const g = byClient.get(r.client_id) ?? { name: r.client_name, rows: [] };
    g.rows.push(r);
    byClient.set(r.client_id, g);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/marketing/campanas" className="flex items-center gap-1 text-sm text-text-muted hover:text-text-primary">
          <ArrowLeft className="h-4 w-4" /> Campañas
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text-primary">Recomendaciones</h1>
        <p className="text-sm text-text-muted">
          Lo que el optimizador propone cambiar, con el motivo y la explicación. Aprobar la aplica en Meta o Google al instante. Los cambios de presupuesto los aprueba un admin.
        </p>
      </div>
      {byClient.size === 0 ? (
        <Card className="text-sm text-text-muted">No hay recomendaciones pendientes. El análisis corre todos los días a las 9:30, o desde la pestaña Pauta de cada cliente.</Card>
      ) : (
        [...byClient].map(([clientId, g]) => (
          <Card key={clientId} className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <CardTitle>{g.name}</CardTitle>
              <Link href={`/clients/${clientId}?tab=pauta`} className="text-xs text-accent hover:underline">
                Ver pauta →
              </Link>
            </div>
            <ul className="flex flex-col divide-y divide-border">
              {g.rows.map((r) => (
                <RecItem key={r.id} rec={r} currency={r.currency ?? "ARS"} canManage canApproveBudget={can(profile, "ads.activate")} />
              ))}
            </ul>
          </Card>
        ))
      )}
    </div>
  );
}
