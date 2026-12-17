"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { deltaPct, formatAdMoney, PLATFORM_LABELS, sumMetrics, type AdsDashboard, type NormalizedMetrics, type PlatformBlock } from "@/lib/adplatforms/types";
import { loadAdsDashboard } from "../adsActions";

// Tablero de pauta en vivo (Meta + Google) con filtro de fechas y
// comparación contra el período anterior. Los datos se piden a las
// plataformas al abrir (con caché de 10 minutos en el servidor).

const PRESETS = [
  { value: "7", label: "Últimos 7 días" },
  { value: "14", label: "Últimos 14 días" },
  { value: "30", label: "Últimos 30 días" },
  { value: "this_month", label: "Este mes" },
  { value: "last_month", label: "Mes pasado" },
  { value: "custom", label: "Elegir fechas" },
] as const;

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function rangeFor(preset: string): { from: string; to: string } {
  const today = new Date();
  if (preset === "this_month") return { from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: iso(today) };
  if (preset === "last_month") {
    return { from: iso(new Date(today.getFullYear(), today.getMonth() - 1, 1)), to: iso(new Date(today.getFullYear(), today.getMonth(), 0)) };
  }
  const days = Number(preset) || 7;
  // Hasta ayer: el día de hoy todavía no cerró.
  const to = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const from = new Date(to.getFullYear(), to.getMonth(), to.getDate() - (days - 1));
  return { from: iso(from), to: iso(to) };
}

const num = (n: number | null | undefined, digits = 0) => (n == null ? "—" : n.toLocaleString("es-AR", { maximumFractionDigits: digits }));
const dateAr = (s: string) => s.split("-").reverse().join("/");

interface KpiDef {
  label: string;
  value: (m: NormalizedMetrics, currency: string) => string;
  raw: (m: NormalizedMetrics) => number | null;
  /** true = más es mejor; false = menos es mejor (costos); null = neutro. */
  better: boolean | null;
  show?: (m: NormalizedMetrics) => boolean;
}

const results = (m: NormalizedMetrics) => m.conversions + (m.messages ?? 0);

const KPIS: KpiDef[] = [
  { label: "Gasto", value: (m, c) => formatAdMoney(m.spend, c), raw: (m) => m.spend, better: null },
  { label: "Impresiones", value: (m) => num(m.impressions), raw: (m) => m.impressions, better: true },
  { label: "Alcance", value: (m) => num(m.reach), raw: (m) => m.reach, better: true, show: (m) => m.reach != null },
  { label: "Clics", value: (m) => num(m.clicks), raw: (m) => m.clicks, better: true },
  { label: "CTR", value: (m) => (m.ctr == null ? "—" : `${num(m.ctr, 2)}%`), raw: (m) => m.ctr, better: true },
  { label: "CPC", value: (m, c) => formatAdMoney(m.cpc, c), raw: (m) => m.cpc, better: false },
  { label: "CPM", value: (m, c) => formatAdMoney(m.cpm, c), raw: (m) => m.cpm, better: false },
  { label: "Conversiones", value: (m) => num(m.conversions, 1), raw: (m) => m.conversions, better: true },
  { label: "Mensajes iniciados", value: (m) => num(m.messages), raw: (m) => m.messages, better: true, show: (m) => m.messages != null },
  { label: "Costo por resultado", value: (m, c) => (results(m) > 0 ? formatAdMoney(m.spend / results(m), c) : "—"), raw: (m) => (results(m) > 0 ? m.spend / results(m) : null), better: false },
  { label: "ROAS", value: (m) => (m.roas == null ? "—" : `${num(m.roas, 2)}x`), raw: (m) => m.roas, better: true, show: (m) => m.conversionValue > 0 },
];

function Delta({ cur, prev, better }: { cur: number | null; prev: number | null; better: boolean | null }) {
  const d = deltaPct(cur, prev);
  if (d == null) return <span className="text-xs text-text-muted">sin comparación</span>;
  const good = better == null || d === 0 ? null : better ? d > 0 : d < 0;
  return (
    <span className={clsx("text-xs font-medium", good == null ? "text-text-muted" : good ? "text-success" : "text-danger")}>
      {d > 0 ? "+" : ""}
      {num(d, 1)}% vs. anterior
    </span>
  );
}

function KpiGrid({ current, previous, currency }: { current: NormalizedMetrics; previous: NormalizedMetrics | null; currency: string }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {KPIS.filter((k) => !k.show || k.show(current) || (previous && k.show(previous))).map((k) => (
        <div key={k.label} className="flex flex-col gap-0.5 rounded-xl border border-border bg-bg/40 px-3 py-2.5">
          <span className="text-[11px] font-medium uppercase tracking-wider text-text-muted">{k.label}</span>
          <span className="num text-lg font-semibold text-text-primary">{k.value(current, currency)}</span>
          <Delta cur={k.raw(current)} prev={previous ? k.raw(previous) : null} better={k.better} />
        </div>
      ))}
    </div>
  );
}

const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  ACTIVE: "success",
  ENABLED: "success",
  PAUSED: "neutral",
  CAMPAIGN_PAUSED: "neutral",
  DISAPPROVED: "danger",
  WITH_ISSUES: "warning",
  PENDING_REVIEW: "warning",
  IN_PROCESS: "warning",
};
const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Activa",
  ENABLED: "Activa",
  PAUSED: "Pausada",
  CAMPAIGN_PAUSED: "Pausada",
  DISAPPROVED: "Rechazada",
  WITH_ISSUES: "Con problemas",
  PENDING_REVIEW: "En revisión",
  IN_PROCESS: "Procesando",
  ARCHIVED: "Archivada",
};

function BlockView({ block }: { block: PlatformBlock }) {
  const c = block.currency;
  const campaigns = block.campaigns.filter((x) => x.metrics.spend > 0 || x.metrics.impressions > 0 || x.status === "ACTIVE" || x.status === "ENABLED");
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="accent">{PLATFORM_LABELS[block.platform]}</Badge>
        <CardTitle>{block.accountName}</CardTitle>
        <span className="text-xs text-text-muted">{c}</span>
      </div>
      <KpiGrid current={block.current} previous={block.previous} currency={c} />

      {block.rejections.length > 0 && (
        <div className="rounded-xl border border-danger/30 bg-danger/5 p-3">
          <p className="flex items-center gap-1.5 text-sm font-medium text-danger">
            <AlertTriangle className="h-4 w-4" /> {block.rejections.length} anuncio{block.rejections.length === 1 ? "" : "s"} rechazado{block.rejections.length === 1 ? "" : "s"}
          </p>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm">
            {block.rejections.slice(0, 10).map((r) => (
              <li key={r.adId}>
                <span className="font-medium text-text-primary">{r.adName}</span>
                {r.campaignName && <span className="text-text-muted"> · {r.campaignName}</span>}
                <span className="block text-xs text-text-muted">Motivo: {r.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {campaigns.length > 0 ? (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-text-muted">
                <th className="px-1 py-1.5 font-medium">Campaña</th>
                <th className="px-1 py-1.5 font-medium">Estado</th>
                <th className="px-1 py-1.5 text-right font-medium">Por día</th>
                <th className="px-1 py-1.5 text-right font-medium">Gasto</th>
                <th className="px-1 py-1.5 text-right font-medium">Clics</th>
                <th className="px-1 py-1.5 text-right font-medium">CTR</th>
                <th className="px-1 py-1.5 text-right font-medium">Resultados</th>
                <th className="px-1 py-1.5 text-right font-medium">Costo/res.</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((x) => {
                const st = x.effectiveStatus ?? x.status;
                const r = results(x.metrics);
                return (
                  <tr key={x.externalId} className="border-t border-border">
                    <td className="max-w-[240px] truncate px-1 py-2 text-text-primary" title={x.name}>
                      {x.name}
                    </td>
                    <td className="px-1 py-2">
                      <Badge tone={STATUS_TONE[st] ?? "neutral"}>{STATUS_LABEL[st] ?? st}</Badge>
                    </td>
                    <td className="num px-1 py-2 text-right">{formatAdMoney(x.dailyBudget, c)}</td>
                    <td className="num px-1 py-2 text-right">{formatAdMoney(x.metrics.spend, c)}</td>
                    <td className="num px-1 py-2 text-right">{num(x.metrics.clicks)}</td>
                    <td className="num px-1 py-2 text-right">{x.metrics.ctr == null ? "—" : `${num(x.metrics.ctr, 2)}%`}</td>
                    <td className="num px-1 py-2 text-right">{num(r, 1)}</td>
                    <td className="num px-1 py-2 text-right">{r > 0 ? formatAdMoney(x.metrics.spend / r, c) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-text-muted">Sin campañas con actividad en el período.</p>
      )}
    </Card>
  );
}

export function AdsDashboardView({ clientId, hasAccounts }: { clientId: string; hasAccounts: boolean }) {
  const [preset, setPreset] = useState<string>("7");
  const [range, setRange] = useState(() => rangeFor("7"));
  const [data, setData] = useState<AdsDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (fresh = false) => {
      if (!hasAccounts) return;
      setLoading(true);
      setError(null);
      const res = await loadAdsDashboard(clientId, range.from, range.to, fresh);
      setLoading(false);
      if (res.error !== undefined) setError(res.error);
      else setData(res.dashboard);
    },
    [clientId, range.from, range.to, hasAccounts]
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (!hasAccounts) return null;

  const sameCurrency = data && data.blocks.length > 1 && new Set(data.blocks.map((b) => b.currency)).size === 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-44">
          <Select
            label="Período"
            value={preset}
            onChange={(e) => {
              setPreset(e.target.value);
              if (e.target.value !== "custom") setRange(rangeFor(e.target.value));
            }}
          >
            {PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </div>
        {preset === "custom" && (
          <>
            <div className="w-40">
              <Input label="Desde" type="date" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))} />
            </div>
            <div className="w-40">
              <Input label="Hasta" type="date" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))} />
            </div>
          </>
        )}
        <Button variant="secondary" onClick={() => load(true)} disabled={loading}>
          <span className="inline-flex items-center gap-1.5">
            <RefreshCw className={clsx("h-4 w-4", loading && "animate-spin")} /> {loading ? "Consultando…" : "Actualizar"}
          </span>
        </Button>
        {data && (
          <span className="pb-2 text-xs text-text-muted">
            {dateAr(data.from)} al {dateAr(data.to)} · comparado con {dateAr(data.prevFrom)} al {dateAr(data.prevTo)} · en vivo
          </span>
        )}
      </div>

      {error && <p className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
      {data?.errors.map((e) => (
        <p key={e.accountId} className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm text-warning">
          {PLATFORM_LABELS[e.platform]} ({e.accountName}): {e.message}
        </p>
      ))}
      {loading && !data && <p className="text-sm text-text-muted">Consultando a las plataformas…</p>}

      {data && sameCurrency && (
        <Card className="flex flex-col gap-3">
          <CardTitle>Total Meta + Google</CardTitle>
          <KpiGrid
            current={sumMetrics(data.blocks.map((b) => b.current))}
            previous={data.blocks.every((b) => b.previous) ? sumMetrics(data.blocks.map((b) => b.previous!)) : null}
            currency={data.blocks[0].currency}
          />
        </Card>
      )}
      {data?.blocks.map((b) => (
        <BlockView key={b.accountId} block={b} />
      ))}
    </div>
  );
}
