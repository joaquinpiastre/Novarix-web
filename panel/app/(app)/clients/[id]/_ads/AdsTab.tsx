"use client";

import Link from "next/link";
import { AlertTriangle, Plus } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { formatAdMoney, PLATFORM_LABELS } from "@/lib/adplatforms/types";
import { ANY_OBJECTIVE_LABELS } from "@/lib/ads/draft";
import type { AdsTabData } from "@/lib/ads/tabData";
import { AdsAccounts } from "./AdsAccounts";
import { AdsDashboardView } from "./AdsDashboardView";
import { AdsRecommendations } from "./AdsRecommendations";
import { AdsSettings } from "./AdsSettings";
import { V2_STATUS_LABELS, V2_STATUS_TONE } from "@/lib/ads/statusLabels";

// Pestaña "Pauta" del cliente: cuentas de Meta y Google, métricas en vivo,
// campañas, recomendaciones, alertas y piloto automático.

export function AdsTab({
  clientId,
  data,
  canManage,
  canActivate,
  canAutopilot,
}: {
  clientId: string;
  data: AdsTabData;
  canManage: boolean;
  canActivate: boolean;
  canAutopilot: boolean;
}) {
  const currency = data.accounts[0]?.currency ?? "ARS";
  const hasAccounts = data.accounts.length > 0;

  return (
    <div className="flex flex-col gap-5">
      {data.alerts.length > 0 && (
        <Card className="flex flex-col gap-2 border-warning/40">
          <CardTitle className="flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-warning" /> Alertas de pauta
          </CardTitle>
          <ul className="flex flex-col gap-1.5 text-sm">
            {data.alerts.map((a) => (
              <li key={a.id} className="flex items-start gap-2">
                <Badge tone={a.severity === "critical" ? "danger" : a.severity === "warning" ? "warning" : "neutral"}>
                  {a.severity === "critical" ? "Crítica" : a.severity === "warning" ? "Atención" : "Info"}
                </Badge>
                <span className="text-text-primary">{a.message}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <AdsAccounts clientId={clientId} accounts={data.accounts} googleConfigured={data.googleConfigured} canManage={canManage} />

      <AdsDashboardView clientId={clientId} hasAccounts={hasAccounts} />

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Campañas del panel</CardTitle>
          {canManage && hasAccounts && (
            <Link
              href={`/marketing/campanas/nueva?cliente=${clientId}`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-accent px-3 text-sm font-medium text-accent-fg hover:bg-accent-hover"
            >
              <Plus className="h-4 w-4" /> Nueva campaña con IA
            </Link>
          )}
        </div>
        {data.campaigns.length === 0 ? (
          <p className="text-sm text-text-muted">Todavía no se crearon campañas desde el panel para este cliente.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {data.campaigns.map((c) => (
              <li key={c.id}>
                <Link href={`/marketing/campanas/${c.id}`} className="flex flex-wrap items-center gap-2 py-2.5 hover:opacity-80">
                  <Badge tone="accent">{PLATFORM_LABELS[c.platform]}</Badge>
                  <span className="text-sm font-medium text-text-primary">{c.name}</span>
                  <span className="text-xs text-text-muted">{ANY_OBJECTIVE_LABELS[c.objective] ?? c.objective}</span>
                  <div className="flex-1" />
                  <span className="num text-xs text-text-muted">{formatAdMoney(c.daily_budget, c.currency)}/día</span>
                  <Badge tone={V2_STATUS_TONE[c.status] ?? "neutral"}>{V2_STATUS_LABELS[c.status] ?? c.status}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <AdsRecommendations
        clientId={clientId}
        pending={data.pending}
        history={data.history}
        lastAnalysis={data.lastAnalysis}
        currency={currency}
        hasAccounts={hasAccounts}
        canManage={canManage}
        canApproveBudget={canActivate}
      />

      <AdsSettings clientId={clientId} settings={data.settings} globalKill={data.globalKill} currency={currency} canManage={canManage} canAutopilot={canAutopilot} />
    </div>
  );
}
