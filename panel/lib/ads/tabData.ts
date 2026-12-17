import "server-only";
import { query, queryOne } from "@/lib/db";
import { listClientAdAccounts, type AdAccountRow } from "@/lib/adplatforms/accounts";
import { isGoogleAdsConfigured } from "@/lib/adplatforms/google";
import { REC_COLUMNS, type RecommendationRow } from "./optimizer/apply";
import { getAdsSettings, isGlobalKillOn, type AdsClientSettings } from "./optimizer/settings";

// Lo que muestra la pestaña Pauta del cliente (todo de la base; las métricas
// se piden en vivo desde la pantalla). Sin tokens.

export interface AdsTabCampaign {
  id: string;
  name: string;
  platform: "meta" | "google";
  status: string;
  objective: string;
  currency: string;
  daily_budget: number;
  end_date: string | null;
  is_v2: boolean;
  created_at: string;
}

export interface AdsAnalysisRow {
  id: string;
  source: "manual" | "scheduled";
  summary: string | null;
  suggestions: string[];
  errors: { account: string; message: string }[];
  created_at: string;
}

export interface AdsTabData {
  accounts: AdAccountRow[];
  settings: AdsClientSettings;
  globalKill: boolean;
  pending: RecommendationRow[];
  history: RecommendationRow[];
  lastAnalysis: AdsAnalysisRow | null;
  alerts: { id: string; severity: string; message: string; created_at: string }[];
  campaigns: AdsTabCampaign[];
  googleConfigured: boolean;
}

export async function loadAdsTabData(clientId: string): Promise<AdsTabData> {
  const [accounts, settings, globalKill, pending, history, lastAnalysis, alerts, campaigns] = await Promise.all([
    listClientAdAccounts(clientId),
    getAdsSettings(clientId),
    isGlobalKillOn(),
    query<RecommendationRow>(`select ${REC_COLUMNS} from ad_recommendations where client_id = $1 and status = 'pending' order by source desc, created_at desc limit 50`, [clientId]),
    query<RecommendationRow>(
      `select ${REC_COLUMNS} from ad_recommendations where client_id = $1 and status in ('applied', 'dismissed', 'failed') order by decided_at desc nulls last limit 15`,
      [clientId]
    ),
    queryOne<AdsAnalysisRow>(
      "select id, source, summary, suggestions, errors, created_at::text from ad_analyses where client_id = $1 order by created_at desc limit 1",
      [clientId]
    ),
    query<{ id: string; severity: string; message: string; created_at: string }>(
      "select id, severity::text as severity, message, created_at::text from alerts where client_id = $1 and resolved = false and kind like 'ads\\_%' order by created_at desc limit 20",
      [clientId]
    ),
    query<AdsTabCampaign>(
      `select id, name, platform, status, objective, currency, daily_budget::float8 as daily_budget, end_date::text, (draft is not null) as is_v2, created_at::text
       from ad_campaigns where client_id = $1 order by created_at desc limit 30`,
      [clientId]
    ),
  ]);
  return { accounts, settings, globalKill, pending, history, lastAnalysis, alerts, campaigns, googleConfigured: isGoogleAdsConfigured() };
}
