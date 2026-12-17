import "server-only";
import { getBoss, ADS_ANALYZE_JOB, ADS_AUTOPILOT_JOB, ADS_BUILD_JOB, ADS_WEEKLY_REPORT_JOB } from "./queue";
import { query } from "@/lib/db";
import { log } from "@/lib/log";
import { buildInMeta } from "@/lib/ads/build";
import { buildV2, enforceV2Caps } from "@/lib/ads/buildV2";
import { runAutopilotAll } from "@/lib/ads/autopilot";
import { analyzeAllClients } from "@/lib/ads/optimizer/analyze";
import { runWeeklyReports } from "@/lib/ads/weeklyReport";

const TZ = { tz: "America/Argentina/Mendoza" };

/**
 * Se llama una vez al boot (instrumentation.ts):
 * - creación de campañas en segundo plano (Meta y Google, siempre en pausa);
 * - revisión diaria: topes duros (fecha de fin y gasto total) de todas las campañas;
 * - análisis diario: recomendaciones, alertas y, si está encendido, piloto automático;
 * - reporte semanal (lunes).
 * Las métricas no se guardan: todo se consulta en vivo a Meta y Google.
 */
export async function startAdsJobs(): Promise<void> {
  const boss = await getBoss();

  await boss.work<{ id: string; actorId?: string | null }>(ADS_BUILD_JOB, async ([job]) => {
    const id = job?.data?.id;
    if (!id) return;
    // Las campañas nuevas tienen borrador; las de "promocionar una publicación" usan el armado anterior.
    const row = await query<{ v2: boolean }>("select draft is not null as v2 from ad_campaigns where id = $1", [id]);
    if (row[0]?.v2) await buildV2(id, job.data.actorId ?? null);
    else await buildInMeta(id);
  });

  await boss.work(ADS_AUTOPILOT_JOB, async () => {
    log.info("ads daily caps: arrancando");
    await runAutopilotAll();
    await enforceV2Caps();
    log.info("ads daily caps: terminado");
  });
  // 9am Mendoza: después de la sync de Meta (6am), con los datos de ayer cerrados.
  await boss.schedule(ADS_AUTOPILOT_JOB, "0 9 * * *", {}, TZ);

  await boss.work(ADS_ANALYZE_JOB, async () => {
    log.info("ads analyze: arrancando");
    await analyzeAllClients();
    log.info("ads analyze: terminado");
  });
  await boss.schedule(ADS_ANALYZE_JOB, "30 9 * * *", {}, TZ);

  await boss.work(ADS_WEEKLY_REPORT_JOB, async () => {
    log.info("ads weekly report: arrancando");
    await runWeeklyReports();
    log.info("ads weekly report: terminado");
  });
  await boss.schedule(ADS_WEEKLY_REPORT_JOB, "0 8 * * 1", {}, TZ);

  // Campañas que quedaron a medio crear (el server se reinició en el medio): se retoman.
  const stuck = await query<{ id: string; created_by: string | null }>(
    "select id, created_by from ad_campaigns where status = 'creating' and updated_at < now() - interval '2 minutes'"
  );
  for (const r of stuck) {
    await boss.send(ADS_BUILD_JOB, { id: r.id, actorId: r.created_by }, { singletonKey: `ads-build-${r.id}`, singletonSeconds: 60, retryLimit: 0 });
  }
  if (stuck.length) log.info("ads: retomando campañas a medio crear", { n: stuck.length });

  log.info("ads jobs registrados");
}
