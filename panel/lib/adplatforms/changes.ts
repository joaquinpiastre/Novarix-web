import "server-only";
import { recordAudit } from "@/lib/audit/log";
import { log } from "@/lib/log";
import { invalidate } from "./cache";
import { platformErrorText } from "./dashboard";
import type { AdAccountRow } from "./accounts";

// Toda escritura en una cuenta publicitaria (Meta o Google) pasa por acá:
// queda en audit_log quién o qué la hizo (persona, piloto automático o el
// creador de campañas), qué cambió, valor anterior y nuevo, y si falló. Los
// tokens nunca entran al log.

export type ChangeSource = "panel" | "recommendation" | "autopilot" | "build";

export const SOURCE_LABELS: Record<ChangeSource, string> = {
  panel: "desde el panel",
  recommendation: "recomendación aprobada",
  autopilot: "piloto automático",
  build: "creación de campaña",
};

export interface AdChange {
  /** null = lo hizo el sistema (piloto automático o un job). */
  actorId: string | null;
  account: Pick<AdAccountRow, "id" | "client_id" | "platform" | "external_id">;
  /** set_status, set_budget, add_negative, create_campaign... */
  action: string;
  /** campaign, adset, ad_group, ad, budget, keyword... */
  entityType: string;
  entityId: string;
  entityName?: string | null;
  before?: unknown;
  after?: unknown;
  source: ChangeSource;
  ip?: string | null;
}

export async function applyAdChange<T>(change: AdChange, fn: () => Promise<T>): Promise<T> {
  const base = {
    actorId: change.actorId,
    entityType: `${change.account.platform}_${change.entityType}`,
    entityId: change.entityId,
    before: change.before,
    ip: change.ip ?? null,
  };
  const context = {
    client_id: change.account.client_id,
    ad_account: change.account.external_id,
    name: change.entityName ?? null,
    by: change.actorId ? SOURCE_LABELS[change.source] : `${SOURCE_LABELS[change.source]} (sistema)`,
  };
  try {
    const result = await fn();
    await recordAudit({ ...base, action: `ads.${change.account.platform}.${change.action}`, after: { ...context, value: change.after ?? null } });
    invalidate(`ads:${change.account.id}:`);
    return result;
  } catch (err) {
    const message = platformErrorText(err);
    log.warn("ads change failed", { action: change.action, platform: change.account.platform, entityId: change.entityId, err: message });
    await recordAudit({
      ...base,
      action: `ads.${change.account.platform}.${change.action}.failed`,
      after: { ...context, value: change.after ?? null, error: message },
    });
    throw err;
  }
}
