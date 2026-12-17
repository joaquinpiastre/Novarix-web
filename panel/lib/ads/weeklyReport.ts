import "server-only";
import { query, queryOne } from "@/lib/db";
import { log } from "@/lib/log";
import { notifyMany } from "@/lib/notifications/create";
import { isAiConfigured } from "@/lib/ai/client";
import { generateMetricsReport } from "@/lib/meta/report";
import { adsTeam } from "./optimizer/alerts";
import { getAdsSettings } from "./optimizer/settings";

// Reporte semanal automático (lunes a la mañana): por cada cliente con
// cuentas publicitarias vinculadas, la IA redacta el reporte de los últimos 7
// días (pauta en vivo de Meta y Google + redes). Si el cliente lo tiene
// configurado, queda compartido en su portal (con PDF descargable).

export async function runWeeklyReports(): Promise<void> {
  if (!isAiConfigured()) {
    log.warn("ads weekly report: IA no configurada, se saltea");
    return;
  }
  const clients = await query<{ client_id: string; name: string }>(
    `select distinct a.client_id, c.name from ad_accounts a join clients c on c.id = a.client_id where c.status <> 'eliminado'`
  );
  for (const c of clients) {
    try {
      const settings = await getAdsSettings(c.client_id);
      if (!settings.weekly_report) continue;
      // Uno por semana (si el job corre dos veces, no se duplica).
      const recent = await queryOne("select 1 from metrics_reports where client_id = $1 and kind = 'weekly' and created_at > now() - interval '6 days'", [c.client_id]);
      if (recent) continue;
      const res = await generateMetricsReport(c.client_id, "last_7", { profileId: null }, "", { kind: "weekly", share: settings.weekly_report_share });
      if (res.error || !res.id) {
        log.info("ads weekly report: sin reporte", { clientId: c.client_id, reason: res.error });
        continue;
      }
      const team = await adsTeam(c.client_id);
      await notifyMany(
        team,
        "ads",
        `Reporte semanal listo: ${c.name}`,
        settings.weekly_report_share ? "Ya está compartido en el portal del cliente." : "Revisalo y compartilo con el cliente.",
        `/clients/${c.client_id}/reportes/${res.id}`
      ).catch(() => undefined);
      if (settings.weekly_report_share) {
        const portalUsers = await query<{ id: string }>("select profile_id as id from client_users where client_id = $1 and active = true", [c.client_id]).catch(() => []);
        await notifyMany(
          portalUsers.map((u) => u.id),
          "report",
          "Tu reporte semanal está listo",
          "Mirá cómo te fue esta semana y los próximos pasos.",
          `/portal/reports/${res.id}`
        ).catch(() => undefined);
      }
    } catch (err) {
      log.error("ads weekly report failed", { clientId: c.client_id, err: String(err) });
    }
  }
}
