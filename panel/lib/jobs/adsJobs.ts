import "server-only";
import { getBoss, ADS_AUTOPILOT_JOB, ADS_BUILD_JOB } from "./queue";
import { query } from "@/lib/db";
import { log } from "@/lib/log";
import { buildInMeta } from "@/lib/ads/build";
import { runAutopilotAll } from "@/lib/ads/autopilot";

/** Se llama una vez al boot (instrumentation.ts): creacion en Meta en segundo plano + piloto automatico diario. */
export async function startAdsJobs(): Promise<void> {
  const boss = await getBoss();

  await boss.work<{ id: string }>(ADS_BUILD_JOB, async ([job]) => {
    if (job?.data?.id) await buildInMeta(job.data.id);
  });

  await boss.work(ADS_AUTOPILOT_JOB, async () => {
    log.info("ads autopilot: arrancando");
    await runAutopilotAll();
    log.info("ads autopilot: terminado");
  });
  // 9am Mendoza: despues de la sync de Meta (6am), con los datos de ayer cerrados.
  await boss.schedule(ADS_AUTOPILOT_JOB, "0 9 * * *", {}, { tz: "America/Argentina/Mendoza" });

  // Campañas que quedaron a medio crear (el server se reinicio en el medio): se retoman.
  const stuck = await query<{ id: string }>("select id from ad_campaigns where status = 'creating' and updated_at < now() - interval '2 minutes'");
  for (const r of stuck) await boss.send(ADS_BUILD_JOB, { id: r.id }, { singletonKey: `ads-build-${r.id}`, singletonSeconds: 60, retryLimit: 0 });
  if (stuck.length) log.info("ads: retomando campañas a medio crear", { n: stuck.length });

  log.info("ads jobs registrados");
}
