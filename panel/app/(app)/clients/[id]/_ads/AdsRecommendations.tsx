"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Sparkles, X } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { formatAdMoney, PLATFORM_LABELS } from "@/lib/adplatforms/types";
import { REC_KIND_LABELS } from "@/lib/ads/optimizer/rules";
import type { RecommendationRow } from "@/lib/ads/optimizer/apply";
import type { AdsAnalysisRow } from "@/lib/ads/tabData";
import { analyzeNow, approveRecommendation, discardRecommendation } from "../adsActions";

const BUDGET = new Set(["raise_budget", "lower_budget"]);
const STATUS_LABEL: Record<string, { label: string; tone: "success" | "neutral" | "danger" | "warning" }> = {
  applied: { label: "Aplicada", tone: "success" },
  dismissed: { label: "Descartada", tone: "neutral" },
  failed: { label: "Falló", tone: "danger" },
  expired: { label: "Vencida", tone: "warning" },
};

const when = (s: string | null) =>
  s ? new Date(s).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Mendoza" }) : "";

export function RecItem({ rec, currency, canApproveBudget, canManage }: { rec: RecommendationRow; currency: string; canApproveBudget: boolean; canManage: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const isBudget = BUDGET.has(rec.kind);
  const canApprove = canManage && (!isBudget || canApproveBudget);

  return (
    <li className="flex flex-col gap-1.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={rec.source === "cap" ? "danger" : rec.kind === "raise_budget" ? "success" : rec.kind === "add_negative" ? "accent" : "warning"}>{REC_KIND_LABELS[rec.kind]}</Badge>
        <span className="text-xs text-text-muted">{PLATFORM_LABELS[rec.platform]}</span>
        <span className="text-sm font-medium text-text-primary">{rec.target_name ?? rec.target_id}</span>
        {rec.campaign_name && rec.campaign_name !== rec.target_name && <span className="text-xs text-text-muted">· {rec.campaign_name}</span>}
      </div>
      {isBudget && rec.current_value != null && rec.proposed_value != null && (
        <p className="num text-sm text-text-primary">
          {formatAdMoney(rec.current_value, currency)} → <strong>{formatAdMoney(rec.proposed_value, currency)}</strong> por día
        </p>
      )}
      <p className="text-sm text-text-muted">{rec.reason}</p>
      {rec.explanation && <p className="rounded-lg bg-accent/5 px-2.5 py-1.5 text-sm text-text-primary">{rec.explanation}</p>}
      {msg && <p className={msg.ok ? "text-xs text-success" : "text-xs text-danger"}>{msg.text}</p>}
      {canManage && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            disabled={pending || !canApprove}
            title={!canApprove ? "Los cambios de presupuesto los aprueba un admin." : undefined}
            onClick={() =>
              start(async () => {
                const res = await approveRecommendation(rec.id);
                setMsg(res.error !== undefined ? { ok: false, text: res.error } : { ok: true, text: res.message });
                router.refresh();
              })
            }
          >
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4" /> {rec.kind === "rotate_creative" ? "Marcar como hecha" : "Aprobar y aplicar"}
            </span>
          </Button>
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await discardRecommendation(rec.id);
                if (res.error !== undefined) setMsg({ ok: false, text: res.error });
                router.refresh();
              })
            }
          >
            <span className="inline-flex items-center gap-1.5">
              <X className="h-4 w-4" /> Descartar
            </span>
          </Button>
          {!canApprove && isBudget && <span className="text-xs text-text-muted">La aprueba un admin.</span>}
        </div>
      )}
    </li>
  );
}

export function AdsRecommendations({
  clientId,
  pending,
  history,
  lastAnalysis,
  currency,
  hasAccounts,
  canManage,
  canApproveBudget,
}: {
  clientId: string;
  pending: RecommendationRow[];
  history: RecommendationRow[];
  lastAnalysis: AdsAnalysisRow | null;
  currency: string;
  hasAccounts: boolean;
  canManage: boolean;
  canApproveBudget: boolean;
}) {
  const router = useRouter();
  const [running, start] = useTransition();
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Recomendaciones</CardTitle>
          <p className="text-xs text-text-muted">
            Reglas fijas sobre las métricas en vivo de 3, 7 y 14 días, explicadas por la IA. Se revisa sola todos los días a las 9:30.
            {lastAnalysis && ` Último análisis: ${when(lastAnalysis.created_at)}${lastAnalysis.source === "scheduled" ? " (automático)" : ""}.`}
          </p>
        </div>
        {canManage && hasAccounts && (
          <Button
            disabled={running}
            onClick={() =>
              start(async () => {
                setError(null);
                setResult(null);
                const res = await analyzeNow(clientId);
                if (res.error !== undefined) setError(res.error);
                else {
                  const parts = [`${res.recommendations} recomendación${res.recommendations === 1 ? "" : "es"}`];
                  if (res.alerts) parts.push(`${res.alerts} alerta${res.alerts === 1 ? "" : "s"} nueva${res.alerts === 1 ? "" : "s"}`);
                  if (res.autoApplied.length) parts.push(`el piloto aplicó ${res.autoApplied.length} cambio${res.autoApplied.length === 1 ? "" : "s"}`);
                  setResult(`Listo: ${parts.join(", ")}.${res.errors.length ? ` Con errores: ${res.errors.join(" · ")}` : ""}`);
                }
                router.refresh();
              })
            }
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" /> {running ? "Analizando…" : "Analizar campañas"}
            </span>
          </Button>
        )}
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      {result && <p className="text-sm text-success">{result}</p>}

      {lastAnalysis?.summary && (
        <div className="rounded-xl border border-border bg-bg/40 p-3 text-sm">
          <p className="text-text-primary">{lastAnalysis.summary}</p>
          {lastAnalysis.suggestions.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-text-muted">
              {lastAnalysis.suggestions.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {lastAnalysis && lastAnalysis.errors.length > 0 && (
        <p className="text-xs text-warning">En el último análisis fallaron: {lastAnalysis.errors.map((e) => `${e.account} (${e.message})`).join(" · ")}</p>
      )}

      {pending.length === 0 ? (
        <p className="text-sm text-text-muted">{hasAccounts ? "No hay recomendaciones pendientes." : "Vinculá una cuenta publicitaria para analizar las campañas."}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {pending.map((r) => (
            <RecItem key={r.id} rec={r} currency={currency} canManage={canManage} canApproveBudget={canApproveBudget} />
          ))}
        </ul>
      )}

      {history.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-medium text-text-muted">Historial ({history.length})</summary>
          <ul className="mt-2 flex flex-col gap-1.5">
            {history.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 text-xs">
                <Badge tone={STATUS_LABEL[r.status]?.tone ?? "neutral"}>{STATUS_LABEL[r.status]?.label ?? r.status}</Badge>
                {r.auto && <Badge tone="accent">Piloto automático</Badge>}
                <span className="text-text-primary">
                  {REC_KIND_LABELS[r.kind]}: {r.target_name}
                </span>
                <span className="text-text-muted">{when(r.decided_at)}</span>
                {r.error && <span className="text-danger">{r.error}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
