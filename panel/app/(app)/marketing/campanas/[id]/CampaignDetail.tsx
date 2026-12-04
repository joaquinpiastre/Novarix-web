"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import clsx from "clsx";
import {
  Bot,
  CircleAlert,
  ExternalLink,
  Film,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  User,
  Users,
} from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import {
  AD_OBJECTIVE_LABELS,
  AD_RESULT_LABELS,
  AD_SOURCE_LABELS,
  AD_STATUS_LABELS,
  AD_STATUS_TONE,
  formatMoney,
  type AdCampaignStatus,
  type AdObjective,
  type AdSource,
  type CampaignStats,
  type ProposalOption,
} from "@/lib/ads/schema";
import { formatDate } from "@/lib/utils/dates";
import {
  activateCampaign,
  endCampaign,
  pauseCampaign,
  refreshCampaign,
  retryBuild,
  saveAutopilot,
  setBudget,
  toggleAd,
} from "../actions";

export interface DetailCampaign {
  id: string;
  client_id: string;
  client_name: string;
  name: string;
  objective: AdObjective;
  status: AdCampaignStatus;
  spec: ProposalOption;
  currency: string;
  daily_budget: number;
  end_date: string | null;
  total_budget: number | null;
  autopilot: boolean;
  max_daily_budget: number;
  max_change_pct: number;
  meta_campaign_id: string | null;
  ad_account_id: string | null;
  progress: string | null;
  last_error: string | null;
  stats: CampaignStats | null;
  stats_updated_at: string | null;
  last_optimized_at: string | null;
  activated_at: string | null;
  created_at: string;
}

export interface DetailAd {
  id: string;
  position: number;
  source: AdSource;
  source_ref: string;
  label: string | null;
  primary_text: string | null;
  headline: string | null;
  status: "pending" | "active" | "paused" | "failed";
  stats: CampaignStats | null;
  meta_ad_id: string | null;
  thumbnail_url: string | null;
  permalink: string | null;
}

export interface DetailEvent {
  id: string;
  kind: string;
  message: string;
  details: Record<string, unknown> | null;
  created_at: string;
  actor_name: string | null;
}

export interface DailyPoint {
  date: string;
  spend: number;
  clicks: number;
  impressions: number;
  conversations: number;
}

function parseAmount(raw: string): number | null {
  const v = raw.trim().replace(/\./g, "").replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Mendoza" });
}

const AD_STATUS: Record<DetailAd["status"], { label: string; tone: "neutral" | "success" | "warning" | "danger" | "accent" }> = {
  pending: { label: "Creándose", tone: "accent" },
  active: { label: "Activo", tone: "success" },
  paused: { label: "Pausado", tone: "neutral" },
  failed: { label: "Con error", tone: "danger" },
};

export function CampaignDetail({ campaign: c, ads, events, daily }: { campaign: DetailCampaign; ads: DetailAd[]; events: DetailEvent[]; daily: DailyPoint[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useTransition();
  const result = AD_RESULT_LABELS[c.objective];
  const s = c.stats;

  // Mientras se crea en Meta, se refresca sola.
  useEffect(() => {
    if (c.status !== "creating") return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [c.status, router]);

  function act(fn: () => Promise<{ error?: string }>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    run(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
      router.refresh();
    });
  }

  const adsManagerUrl =
    c.meta_campaign_id && c.ad_account_id
      ? `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${c.ad_account_id}&selected_campaign_ids=${c.meta_campaign_id}`
      : null;
  const a = c.spec.audience;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={AD_STATUS_TONE[c.status]}>{AD_STATUS_LABELS[c.status]}</Badge>
            <Badge tone="neutral">{AD_OBJECTIVE_LABELS[c.objective]}</Badge>
            {c.autopilot && <Badge tone="accent">Piloto automático</Badge>}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text-primary">{c.name}</h1>
          <p className="text-sm text-text-muted">
            <Link href={`/clients/${c.client_id}`} className="hover:text-accent">
              {c.client_name}
            </Link>{" "}
            · {formatMoney(c.daily_budget, c.currency)}/día{c.end_date ? ` · hasta el ${formatDate(c.end_date)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {adsManagerUrl && (
            <a href={adsManagerUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm text-text-muted hover:text-text-primary">
              Ver en Meta <ExternalLink className="h-4 w-4" />
            </a>
          )}
          {(c.status === "review" || c.status === "paused") && (
            <Button
              disabled={pending}
              onClick={() =>
                act(
                  () => activateCampaign(c.id),
                  `¿Activar "${c.name}"? Empieza a gastar ${formatMoney(c.daily_budget, c.currency)} por día de la cuenta del cliente.`
                )
              }
            >
              <Play className="h-4 w-4" /> {c.status === "review" ? "Activar campaña" : "Reanudar"}
            </Button>
          )}
          {c.status === "active" && (
            <Button variant="secondary" disabled={pending} onClick={() => act(() => pauseCampaign(c.id))}>
              <Pause className="h-4 w-4" /> Pausar
            </Button>
          )}
          {(c.status === "review" || c.status === "paused" || c.status === "active") && (
            <Button
              variant="danger"
              disabled={pending}
              onClick={() => act(() => endCampaign(c.id), "¿Terminar la campaña? Se pausa en Meta y el piloto automático deja de manejarla.")}
            >
              <Square className="h-4 w-4" /> Terminar
            </Button>
          )}
        </div>
      </div>

      {error && <Card className="border-danger/40 text-sm text-danger">{error}</Card>}

      {c.status === "creating" && (
        <Card className="flex items-center gap-3 text-sm">
          <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-accent" />
          <div>
            <p className="font-medium text-text-primary">Creando la campaña en Meta…</p>
            <p className="text-text-muted">{c.progress ?? "Arrancando"}. Si hay que procesar un video puede tardar unos minutos; podés salir de esta pantalla.</p>
          </div>
        </Card>
      )}
      {c.status === "failed" && (
        <Card className="flex flex-col gap-3 border-danger/40 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div>
              <p className="font-medium text-text-primary">No se pudo terminar de crear{c.progress ? ` (${c.progress.toLowerCase()})` : ""}</p>
              <p className="text-text-muted">{c.last_error}</p>
            </div>
          </div>
          <Button variant="secondary" disabled={pending} onClick={() => act(() => retryBuild(c.id))}>
            <RotateCcw className="h-4 w-4" /> Reintentar
          </Button>
        </Card>
      )}
      {c.status === "review" && (
        <Card className="border-warning/40 text-sm">
          <p className="font-medium text-text-primary">Creada en Meta, en pausa: todavía no gasta nada.</p>
          <p className="text-text-muted">
            Revisá los anuncios (podés verlos en Meta) y activala cuando quieras. Meta revisa cada anuncio antes de mostrarlo; suele tardar de minutos a unas horas.
          </p>
        </Card>
      )}

      <Card>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Resultados</CardTitle>
          <div className="flex items-center gap-2 text-xs text-text-muted">
            {c.stats_updated_at && <span>Actualizado {dateTime(c.stats_updated_at)}</span>}
            {c.meta_campaign_id && (
              <Button variant="ghost" className="min-h-8 px-2" disabled={pending} onClick={() => act(() => refreshCampaign(c.id))} title="Actualizar desde Meta">
                <RefreshCw className={clsx("h-4 w-4", pending && "animate-spin")} />
              </Button>
            )}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Gastado" value={s ? formatMoney(s.spend, c.currency) : "—"} />
          <Stat label={result.many.charAt(0).toUpperCase() + result.many.slice(1)} value={s ? String(s.results) : "—"} />
          <Stat label={`Costo por ${result.one.split(" ")[0]}`} value={s?.cost_per_result ? formatMoney(s.cost_per_result, c.currency) : "—"} />
          <Stat label="Alcance" value={s ? s.reach.toLocaleString("es-AR") : "—"} />
          <Stat label="CTR" value={s?.ctr != null ? `${s.ctr.toFixed(2)}%` : "—"} />
          <Stat label="Frecuencia" value={s?.frequency != null ? s.frequency.toFixed(2) : "—"} />
        </div>
        {s?.effective_status && c.status !== "creating" && (
          <p className="mt-3 text-xs text-text-muted">
            Estado en Meta: {s.effective_status}
            {s.review_feedback ? ` — ${s.review_feedback}` : ""}
          </p>
        )}
        {daily.length > 0 && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-xs text-accent">Ver por día</summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-text-muted">
                    <th className="py-1 pr-3">Día</th>
                    <th className="py-1 pr-3">Gasto</th>
                    <th className="py-1 pr-3">Impresiones</th>
                    <th className="py-1 pr-3">Clics</th>
                    {c.objective === "whatsapp" && <th className="py-1">Conversaciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {daily.map((d) => (
                    <tr key={d.date}>
                      <td className="py-1 pr-3">{formatDate(d.date)}</td>
                      <td className="py-1 pr-3">{formatMoney(d.spend, c.currency)}</td>
                      <td className="py-1 pr-3">{d.impressions.toLocaleString("es-AR")}</td>
                      <td className="py-1 pr-3">{d.clicks.toLocaleString("es-AR")}</td>
                      {c.objective === "whatsapp" && <td className="py-1">{d.conversations}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardTitle>Anuncios</CardTitle>
            <div className="mt-3 flex flex-col gap-3">
              {ads.map((ad) => (
                <div key={ad.id} className="flex gap-3 rounded-xl border border-border p-2.5">
                  {ad.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ad.thumbnail_url} alt="" className="h-24 w-[76px] shrink-0 rounded-lg object-cover" />
                  ) : (
                    <div className="flex h-24 w-[76px] shrink-0 items-center justify-center rounded-lg bg-surface-hover text-text-muted">
                      <Film className="h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={AD_STATUS[ad.status].tone}>{AD_STATUS[ad.status].label}</Badge>
                      <span className="text-[11px] text-text-muted">{AD_SOURCE_LABELS[ad.source]}</span>
                      {ad.permalink && (
                        <a href={ad.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[11px] text-accent hover:underline">
                          ver <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    {ad.headline && <p className="mt-1 font-medium text-text-primary">{ad.headline}</p>}
                    {ad.primary_text && <p className="line-clamp-3 whitespace-pre-line text-text-muted">{ad.primary_text}</p>}
                    {ad.stats && (
                      <p className="mt-1 text-xs text-text-muted">
                        {formatMoney(ad.stats.spend, c.currency)} · {ad.stats.results} {ad.stats.results === 1 ? result.one : result.many}
                        {ad.stats.cost_per_result ? ` · ${formatMoney(ad.stats.cost_per_result, c.currency)} c/u` : ""}
                        {ad.stats.ctr != null ? ` · CTR ${ad.stats.ctr.toFixed(2)}%` : ""}
                        {ad.stats.effective_status ? ` · ${ad.stats.effective_status}` : ""}
                      </p>
                    )}
                  </div>
                  {ad.meta_ad_id && (ad.status === "active" || ad.status === "paused") && c.status !== "ended" && (
                    <Button
                      variant="ghost"
                      className="min-h-8 shrink-0 self-start px-2 text-xs"
                      disabled={pending}
                      onClick={() => act(() => toggleAd(ad.id, ad.status === "active" ? "paused" : "active"))}
                    >
                      {ad.status === "active" ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {ad.status === "active" ? "Pausar" : "Reactivar"}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardTitle>Estrategia</CardTitle>
            <p className="mt-2 text-sm text-text-muted">{c.spec.why}</p>
            <div className="mt-3 flex items-start gap-2 rounded-xl bg-surface-hover/60 p-3 text-sm">
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" />
              <div>
                <p className="text-text-primary">{a.description}</p>
                <p className="text-xs text-text-muted">
                  {a.cities.length ? a.cities.map((x) => `${x.name} (+${x.radius_km} km)`).join(", ") : "Todo el país"} · {a.age_min}–{a.age_max} años
                  {a.interests.length ? ` · ${a.interests.join(", ")}` : " · público abierto"}
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm">
              <span className="font-medium text-text-primary">Esperado:</span> <span className="text-text-muted">{c.spec.expected_results}</span>
            </p>
            <p className="mt-1 text-sm">
              <span className="font-medium text-text-primary">KPI:</span> <span className="text-text-muted">{c.spec.kpi}</span>
            </p>
            {c.spec.whatsapp_greeting && <p className="mt-1 text-sm text-text-muted">Mensaje de WhatsApp: “{c.spec.whatsapp_greeting}”</p>}
            {c.spec.link_url && (
              <p className="mt-1 truncate text-sm text-text-muted">
                Destino:{" "}
                <a href={c.spec.link_url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                  {c.spec.link_url}
                </a>
              </p>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          {c.status !== "creating" && c.status !== "failed" && c.status !== "ended" && <BudgetCard campaign={c} />}
          {c.status !== "failed" && c.status !== "ended" && <AutopilotCard campaign={c} />}

          <Card>
            <CardTitle>Historial</CardTitle>
            {events.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">Sin movimientos todavía.</p>
            ) : (
              <ol className="mt-3 flex flex-col gap-3">
                {events.map((e) => (
                  <li key={e.id} className="flex gap-2.5 text-sm">
                    <span
                      className={clsx(
                        "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                        e.kind === "error" ? "bg-danger/15 text-danger" : e.actor_name ? "bg-surface-hover text-text-muted" : "bg-accent/15 text-accent"
                      )}
                    >
                      {e.actor_name ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0">
                      <p className="whitespace-pre-line text-text-primary">{e.message}</p>
                      <p className="text-[11px] text-text-muted">
                        {e.actor_name ?? "IA"} · {dateTime(e.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-hover/60 p-3">
      <p className="text-[11px] text-text-muted">{label}</p>
      <p className="mt-0.5 text-lg font-semibold text-text-primary">{value}</p>
    </div>
  );
}

function BudgetCard({ campaign: c }: { campaign: DetailCampaign }) {
  const router = useRouter();
  const [value, setValue] = useState(String(c.daily_budget));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, run] = useTransition();
  return (
    <Card>
      <CardTitle>Presupuesto diario</CardTitle>
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = parseAmount(value);
          if (!n) return setMsg({ ok: false, text: "Poné un monto válido." });
          run(async () => {
            const res = await setBudget(c.id, n);
            setMsg(res.error ? { ok: false, text: res.error } : { ok: true, text: "Presupuesto actualizado en Meta." });
            router.refresh();
          });
        }}
      >
        <div className="flex-1">
          <Input label={c.currency} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "Guardar"}
        </Button>
      </form>
      {msg && <p className={clsx("mt-2 text-xs", msg.ok ? "text-success" : "text-danger")}>{msg.text}</p>}
    </Card>
  );
}

function AutopilotCard({ campaign: c }: { campaign: DetailCampaign }) {
  const router = useRouter();
  const [on, setOn] = useState(c.autopilot);
  const [max, setMax] = useState(String(c.max_daily_budget));
  const [pct, setPct] = useState(String(c.max_change_pct));
  const [total, setTotal] = useState(c.total_budget ? String(c.total_budget) : "");
  const [end, setEnd] = useState(c.end_date ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, run] = useTransition();

  return (
    <Card>
      <CardTitle>Piloto automático</CardTitle>
      <p className="mt-1 text-xs text-text-muted">
        Todos los días a las 9 la IA revisa la campaña: pausa anuncios que rinden mal, mueve el presupuesto de a poco dentro del tope y la frena si llega al gasto total o a la fecha de fin.
        {c.last_optimized_at ? ` Última revisión: ${dateTime(c.last_optimized_at)}.` : ""}
      </p>
      <form
        className="mt-3 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const res = await saveAutopilot(c.id, {
              autopilot: on,
              max_daily_budget: parseAmount(max) ?? c.max_daily_budget,
              max_change_pct: Math.round(Number(pct)) || 20,
              total_budget: parseAmount(total),
              end_date: end || null,
            });
            setMsg(res.error ? { ok: false, text: res.error } : { ok: true, text: "Guardado." });
            router.refresh();
          });
        }}
      >
        <label className="flex items-center gap-2 text-sm font-medium text-text-primary">
          <input type="checkbox" className="h-4 w-4" checked={on} onChange={(e) => setOn(e.target.checked)} />
          Que la IA la maneje sola
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Input label={`Tope diario (${c.currency})`} inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
          <Input label="Cambio máx. por vez (%)" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value.replace(/\D/g, ""))} />
          <Input label={`Gasto total máx. (${c.currency})`} inputMode="decimal" placeholder="Sin tope" value={total} onChange={(e) => setTotal(e.target.value)} />
          <Input label="Termina el" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "Guardar"}
        </Button>
        {msg && <p className={clsx("text-xs", msg.ok ? "text-success" : "text-danger")}>{msg.text}</p>}
      </form>
    </Card>
  );
}
