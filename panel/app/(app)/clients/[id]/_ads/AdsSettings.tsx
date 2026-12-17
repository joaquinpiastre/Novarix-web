"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { OctagonX } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import type { AdsClientSettings } from "@/lib/ads/optimizer/settings";
import { emergencyStopClient, saveAdsClientSettings } from "../adsActions";

export function AdsSettings({
  clientId,
  settings,
  globalKill,
  currency,
  canManage,
  canAutopilot,
}: {
  clientId: string;
  settings: AdsClientSettings;
  globalKill: boolean;
  currency: string;
  canManage: boolean;
  canAutopilot: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [monthly, setMonthly] = useState(settings.monthly_budget?.toString() ?? "");
  const [maxPct, setMaxPct] = useState(String(settings.max_change_pct));
  const [minSpend, setMinSpend] = useState(settings.min_spend_to_judge?.toString() ?? "");

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      setSaved(false);
      const res = await fn();
      if (res.error !== undefined) setError(res.error);
      else {
        setSaved(true);
        router.refresh();
      }
    });

  const toNum = (s: string) => (s.trim() === "" ? null : Number(s.replace(/\./g, "").replace(",", ".")));

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Piloto automático y límites</CardTitle>
        <div className="flex items-center gap-2">
          {globalKill && <Badge tone="danger">Apagado de emergencia global activo</Badge>}
          <Badge tone={settings.autopilot_enabled && !globalKill ? "success" : "neutral"}>
            Piloto {settings.autopilot_enabled && !globalKill ? "encendido" : "apagado"}
          </Badge>
        </div>
      </div>
      <p className="text-xs text-text-muted">
        Con el piloto encendido, el análisis diario aplica solo las recomendaciones que pasan los límites: solo pausa o cambia presupuestos de campañas creadas desde el
        panel, nunca crea ni activa nada, nunca supera el presupuesto mensual y cambia como máximo el % por día que pongas. Cada cambio queda en el historial y avisa al
        equipo.
      </p>

      <div className="grid gap-3 sm:grid-cols-3">
        <Input
          label={`Presupuesto mensual máximo (${currency})`}
          inputMode="decimal"
          value={monthly}
          onChange={(e) => setMonthly(e.target.value)}
          disabled={!canAutopilot}
          placeholder="Sin tope"
        />
        <Input label="Cambio máximo de presupuesto por día (%)" type="number" min={5} max={50} value={maxPct} onChange={(e) => setMaxPct(e.target.value)} disabled={!canAutopilot} />
        <Input
          label={`Gasto mínimo para juzgar (${currency})`}
          inputMode="decimal"
          value={minSpend}
          onChange={(e) => setMinSpend(e.target.value)}
          disabled={!canManage}
          placeholder="Automático"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {canManage && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() =>
              run(() =>
                saveAdsClientSettings(clientId, {
                  ...(canAutopilot ? { monthly_budget: toNum(monthly), max_change_pct: Number(maxPct) } : {}),
                  min_spend_to_judge: toNum(minSpend),
                })
              )
            }
          >
            Guardar límites
          </Button>
        )}
        {canAutopilot && !settings.autopilot_enabled && (
          <Button
            disabled={pending || globalKill}
            onClick={() => {
              if (!confirm("¿Prender el piloto automático? Va a pausar y ajustar presupuestos solo, dentro de los límites.")) return;
              run(() => saveAdsClientSettings(clientId, { autopilot_enabled: true, monthly_budget: toNum(monthly), max_change_pct: Number(maxPct) }));
            }}
          >
            Prender piloto automático
          </Button>
        )}
        {settings.autopilot_enabled && canManage && (
          <Button variant="danger" disabled={pending} onClick={() => run(() => emergencyStopClient(clientId))}>
            <span className="inline-flex items-center gap-1.5">
              <OctagonX className="h-4 w-4" /> Apagado de emergencia
            </span>
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <span className="text-xs font-medium text-text-muted">Reporte semanal (lunes 8 am, redactado por IA)</span>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.weekly_report}
            disabled={!canManage || pending}
            onChange={(e) => run(() => saveAdsClientSettings(clientId, { weekly_report: e.target.checked }))}
          />
          Generar el reporte semanal
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.weekly_report_share}
            disabled={!canManage || pending || !settings.weekly_report}
            onChange={(e) => run(() => saveAdsClientSettings(clientId, { weekly_report_share: e.target.checked }))}
          />
          Compartirlo solo en el portal del cliente (con PDF descargable)
        </label>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      {saved && <p className="text-sm text-success">Guardado.</p>}
    </Card>
  );
}
