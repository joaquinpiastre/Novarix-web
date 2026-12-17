import "server-only";
import { query } from "@/lib/db";
import { notifyMany } from "@/lib/notifications/create";
import { formatAdMoney } from "@/lib/adplatforms/types";
import { THRESHOLDS } from "./rules";
import type { AccountSnapshot } from "./collect";

// Alertas de pauta en el panel (tabla alerts, la misma de las métricas):
// gasto anormal, anuncio rechazado, presupuesto mensual casi agotado y caída
// fuerte de resultados. Todas empiezan con "ads_" y se resuelven solas cuando
// la situación deja de pasar. Cada alerta nueva avisa al equipo del cliente.

/** Equipo que recibe avisos de pauta del cliente: su equipo de marketing, el responsable y los admins. */
export async function adsTeam(clientId: string): Promise<string[]> {
  const rows = await query<{ id: string }>(
    `select p.id from client_team ct join profiles p on p.id = ct.profile_id
       where ct.client_id = $1 and p.role in ('marketing', 'marketing_admin')
     union select account_owner_id from clients where id = $1 and account_owner_id is not null
     union select id from profiles where role = 'admin'`,
    [clientId]
  );
  return [...new Set(rows.map((r) => r.id))];
}

interface AlertSpec {
  kind: string;
  severity: "info" | "warning" | "critical";
  message: string;
}

const SPIKE_FACTOR = 2;
const DROP_FACTOR = 0.6;

/** Alertas que corresponden según los datos en vivo (función pura). */
export function computeAdsAlerts(input: {
  snapshots: AccountSnapshot[];
  monthlyBudget: number | null;
  monthSpend: number;
  currency: string;
}): AlertSpec[] {
  const out: AlertSpec[] = [];
  for (const s of input.snapshots) {
    const label = `${s.account.platform === "meta" ? "Meta" : "Google"} (${s.account.name ?? s.account.external_id})`;
    // Gasto anormal: ayer gastó más del doble del promedio de los 7 días anteriores.
    if (s.daily.length >= 4) {
      const last = s.daily[s.daily.length - 1];
      const before = s.daily.slice(0, -1);
      const avg = before.reduce((a, d) => a + d.spend, 0) / before.length;
      if (avg > 0 && last.spend > avg * SPIKE_FACTOR && last.spend - avg >= 1) {
        out.push({
          kind: `ads_spend_anomaly:${s.account.id}`,
          severity: "warning",
          message: `Gasto anormal en ${label}: ayer se gastaron ${formatAdMoney(last.spend, s.currency)}, más del doble del promedio diario (${formatAdMoney(avg, s.currency)}).`,
        });
      }
    }
    // Anuncios rechazados por la plataforma, con el motivo.
    for (const r of s.rejections) {
      out.push({
        kind: `ads_rejected:${r.id}`.slice(0, 200),
        severity: "critical",
        message: `${label} rechazó el anuncio "${r.name}"${r.campaignName ? ` de "${r.campaignName}"` : ""}. Motivo: ${r.reason}`,
      });
    }
    // Caída fuerte de resultados: últimos 7 días contra los 7 anteriores.
    const r7 = s.totals.d7.conversions + (s.totals.d7.messages ?? 0);
    const r14 = s.totals.d14.conversions + (s.totals.d14.messages ?? 0);
    const prev7 = r14 - r7;
    if (prev7 >= 5 && r7 < prev7 * DROP_FACTOR) {
      out.push({
        kind: `ads_results_drop:${s.account.id}`,
        severity: "warning",
        message: `Caída fuerte de resultados en ${label}: ${Math.round(r7)} en los últimos 7 días contra ${Math.round(prev7)} en los 7 anteriores.`,
      });
    }
  }
  if (input.monthlyBudget && input.monthlyBudget > 0) {
    const used = (input.monthSpend / input.monthlyBudget) * 100;
    if (used >= 100) {
      out.push({
        kind: "ads_monthly_budget_over",
        severity: "critical",
        message: `Se alcanzó el presupuesto mensual de pauta: ${formatAdMoney(input.monthSpend, input.currency)} de ${formatAdMoney(input.monthlyBudget, input.currency)}.`,
      });
    } else if (used >= THRESHOLDS.monthlyWarnPct) {
      out.push({
        kind: "ads_monthly_budget",
        severity: "warning",
        message: `El presupuesto mensual de pauta está casi agotado: se usó el ${Math.round(used)}% (${formatAdMoney(input.monthSpend, input.currency)} de ${formatAdMoney(input.monthlyBudget, input.currency)}).`,
      });
    }
  }
  return out;
}

/** Crea las alertas nuevas (avisando al equipo) y resuelve las de pauta que ya no aplican. */
export async function syncAdsAlerts(clientId: string, alerts: AlertSpec[], opts: { accountsChecked: string[] }): Promise<number> {
  const open = await query<{ id: string; kind: string }>("select id, kind from alerts where client_id = $1 and resolved = false and kind like 'ads\\_%'", [clientId]);
  const openKinds = new Set(open.map((a) => a.kind));
  const wanted = new Set(alerts.map((a) => a.kind));

  const created: AlertSpec[] = [];
  for (const a of alerts) {
    if (openKinds.has(a.kind)) continue;
    await query("insert into alerts (client_id, severity, kind, message) values ($1, $2, $3, $4)", [clientId, a.severity, a.kind, a.message]);
    created.push(a);
  }
  // Se resuelven solo las de cuentas que se pudieron revisar (si una falló, sus alertas quedan).
  for (const a of open) {
    if (wanted.has(a.kind)) continue;
    const accountScoped = a.kind.startsWith("ads_spend_anomaly:") || a.kind.startsWith("ads_results_drop:");
    if (accountScoped && !opts.accountsChecked.some((id) => a.kind.endsWith(id))) continue;
    await query("update alerts set resolved = true, resolved_at = now() where id = $1", [a.id]);
  }

  if (created.length) {
    const team = await adsTeam(clientId);
    const name = (await query<{ name: string }>("select name from clients where id = $1", [clientId]))[0]?.name ?? "cliente";
    const title = created.length === 1 ? `Alerta de pauta: ${name}` : `${created.length} alertas de pauta: ${name}`;
    await notifyMany(team, "ads", title, created.map((a) => a.message).join("\n"), `/clients/${clientId}?tab=pauta`).catch(() => undefined);
  }
  return created.length;
}
