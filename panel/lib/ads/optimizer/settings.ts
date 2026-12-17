import "server-only";
import { query, queryOne } from "@/lib/db";

export interface AdsClientSettings {
  client_id: string;
  monthly_budget: number | null;
  autopilot_enabled: boolean;
  max_change_pct: number;
  min_spend_to_judge: number | null;
  weekly_report: boolean;
  weekly_report_share: boolean;
  updated_at: string | null;
}

export async function getAdsSettings(clientId: string): Promise<AdsClientSettings> {
  const row = await queryOne<AdsClientSettings>(
    `select client_id, monthly_budget::float8 as monthly_budget, autopilot_enabled, max_change_pct,
            min_spend_to_judge::float8 as min_spend_to_judge, weekly_report, weekly_report_share, updated_at::text
     from ads_client_settings where client_id = $1`,
    [clientId]
  );
  return (
    row ?? {
      client_id: clientId,
      monthly_budget: null,
      autopilot_enabled: false,
      max_change_pct: 20,
      min_spend_to_judge: null,
      weekly_report: true,
      weekly_report_share: true,
      updated_at: null,
    }
  );
}

export async function saveAdsSettings(clientId: string, patch: Partial<Omit<AdsClientSettings, "client_id" | "updated_at">>, actorId: string): Promise<AdsClientSettings> {
  const cur = await getAdsSettings(clientId);
  const next = { ...cur, ...patch };
  await query(
    `insert into ads_client_settings (client_id, monthly_budget, autopilot_enabled, max_change_pct, min_spend_to_judge, weekly_report, weekly_report_share, updated_by, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8, now())
     on conflict (client_id) do update set monthly_budget = excluded.monthly_budget, autopilot_enabled = excluded.autopilot_enabled,
       max_change_pct = excluded.max_change_pct, min_spend_to_judge = excluded.min_spend_to_judge, weekly_report = excluded.weekly_report,
       weekly_report_share = excluded.weekly_report_share, updated_by = excluded.updated_by, updated_at = now()`,
    [clientId, next.monthly_budget, next.autopilot_enabled, next.max_change_pct, next.min_spend_to_judge, next.weekly_report, next.weekly_report_share, actorId]
  );
  return getAdsSettings(clientId);
}

export async function isGlobalKillOn(): Promise<boolean> {
  const row = await queryOne<{ autopilot_kill: boolean }>("select autopilot_kill from ads_global_settings where id = 1");
  return row?.autopilot_kill ?? false;
}

export async function setGlobalKill(on: boolean, actorId: string): Promise<void> {
  await query(
    `insert into ads_global_settings (id, autopilot_kill, updated_by, updated_at) values (1, $1, $2, now())
     on conflict (id) do update set autopilot_kill = excluded.autopilot_kill, updated_by = excluded.updated_by, updated_at = now()`,
    [on, actorId]
  );
}
