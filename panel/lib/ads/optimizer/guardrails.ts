// Límites del piloto automático (sin servidor: se testean solos).
// El piloto SOLO aplica una recomendación si pasa todos estos controles.
// Nunca crea ni activa nada: solo pausa o escala lo que ya existe.

import type { RecKind } from "./rules";

export interface AutopilotRec {
  kind: RecKind;
  targetId: string;
  campaignId: string;
  current: number | null;
  proposed: number | null;
}

export interface AutopilotContext {
  /** Apagado de emergencia global. */
  globalKill: boolean;
  /** Piloto encendido para el cliente. */
  enabled: boolean;
  maxChangePct: number;
  monthlyBudget: number | null;
  monthSpend: number;
  dailyTotal: number;
  daysLeft: number;
  /** Campañas creadas desde el panel: las únicas que el piloto toca. */
  panelCampaigns: Set<string>;
  /** Objetivos (anuncio/presupuesto) que ya cambiaron en las últimas 24 h. */
  changedRecently: Set<string>;
}

/** Lo único que el piloto puede hacer solo. */
export const AUTOPILOT_KINDS: RecKind[] = ["pause_ad", "pause_campaign", "raise_budget", "lower_budget"];

export type GuardResult = { ok: true } | { ok: false; why: string };

export function autopilotAllows(rec: AutopilotRec, ctx: AutopilotContext): GuardResult {
  if (ctx.globalKill) return { ok: false, why: "El apagado de emergencia global está activado." };
  if (!ctx.enabled) return { ok: false, why: "El piloto automático está apagado para este cliente." };
  if (!AUTOPILOT_KINDS.includes(rec.kind)) return { ok: false, why: "El piloto solo pausa o cambia presupuestos; esto lo tiene que aprobar una persona." };
  if (!ctx.panelCampaigns.has(rec.campaignId)) return { ok: false, why: "La campaña no se creó desde el panel." };
  if (ctx.changedRecently.has(rec.targetId)) return { ok: false, why: "Ya se cambió en las últimas 24 horas." };

  if (rec.kind === "raise_budget" || rec.kind === "lower_budget") {
    if (rec.current == null || rec.proposed == null || rec.current <= 0) return { ok: false, why: "Falta el presupuesto actual." };
    const change = ((rec.proposed - rec.current) / rec.current) * 100;
    if (Math.abs(change) > ctx.maxChangePct + 0.01) {
      return { ok: false, why: `El cambio (${change.toFixed(1)}%) supera el máximo por día (±${ctx.maxChangePct}%).` };
    }
    if (rec.kind === "raise_budget") {
      if (rec.proposed <= rec.current) return { ok: false, why: "No es una suba." };
      // Sin tope mensual cargado no se puede garantizar no pasarse: no se sube solo.
      if (!ctx.monthlyBudget) return { ok: false, why: "Para subir presupuestos solo hay que cargar el presupuesto mensual máximo." };
      const projected = ctx.monthSpend + (ctx.dailyTotal - rec.current + rec.proposed) * ctx.daysLeft;
      if (projected > ctx.monthlyBudget) {
        return { ok: false, why: "Con la suba, el gasto proyectado del mes superaría el presupuesto mensual máximo." };
      }
    } else if (rec.proposed >= rec.current) {
      return { ok: false, why: "No es una baja." };
    }
  }
  return { ok: true };
}

/** Días que quedan del mes contando hoy (UTC-3). */
export function daysLeftInMonth(now = new Date()): number {
  const ar = new Date(now.getTime() - 3 * 3600_000);
  const y = ar.getUTCFullYear();
  const m = ar.getUTCMonth();
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return last - ar.getUTCDate() + 1;
}
