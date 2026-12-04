"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import clsx from "clsx";
import { AlertTriangle, Check, ExternalLink, Film, Image as ImageIcon, LoaderCircle, Sparkles, Upload, Users, Wand2 } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { postToBucket } from "@/lib/library/browserUpload";
import {
  AD_OBJECTIVE_LABELS,
  AD_SOURCE_LABELS,
  formatMoney,
  type AdObjective,
  type AvailableCreative,
  type Proposal,
  type ProposalOption,
} from "@/lib/ads/schema";
import { cancelUpload, finishUpload, startUpload } from "../../biblioteca/actions";
import { createFromOption, proposeCampaigns } from "../actions";

export interface NewCampaignSetup {
  clientId: string;
  adAccountName: string;
  currency: string;
  minDailyBudget: number;
  pageName: string | null;
  instagram: string | null;
  canManageAds: boolean;
  websiteUrl: string | null;
  objectives: { objective: AdObjective; available: boolean; reason?: string }[];
  creatives: AvailableCreative[];
}

const keyOf = (c: { source: string; ref: string }) => `${c.source}:${c.ref}`;

function parseAmount(raw: string): number | null {
  const v = raw.trim().replace(/\./g, "").replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function Thumb({ c, className }: { c: { thumbnail_url?: string | null; source: string; isVideo?: boolean }; className?: string }) {
  if (c.thumbnail_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={c.thumbnail_url} alt="" className={clsx("object-cover", className)} loading="lazy" />;
  }
  return (
    <div className={clsx("flex items-center justify-center bg-surface-hover text-text-muted", className)}>
      {c.source === "library_video" || c.isVideo ? <Film className="h-6 w-6" /> : <ImageIcon className="h-6 w-6" />}
    </div>
  );
}

export function NewCampaign({ setup, initialCreative }: { setup: NewCampaignSetup; initialCreative: string | null }) {
  const router = useRouter();
  const [objective, setObjective] = useState<AdObjective | null>(null);
  const [creative, setCreative] = useState<string | null>(
    initialCreative && setup.creatives.some((c) => keyOf(c) === initialCreative) ? initialCreative : null
  );
  const [onlyVideos, setOnlyVideos] = useState(true);
  const [budget, setBudget] = useState("");
  const [days, setDays] = useState("");
  const [instructions, setInstructions] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ proposalId: string; proposal: Proposal } | null>(null);
  const [pending, run] = useTransition();
  const [upload, setUpload] = useState<{ name: string; progress: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const visible = setup.creatives.filter((c) => !onlyVideos || c.isVideo);
  const chosen = setup.creatives.find((c) => keyOf(c) === creative) ?? null;

  async function uploadVideo(file: File) {
    setError(null);
    if (!file.type.startsWith("video/")) {
      setError("Elegí un archivo de video (MP4 o MOV).");
      return;
    }
    setUpload({ name: file.name, progress: 0 });
    const res = await startUpload({ client_id: setup.clientId, folder: "Anuncios", filename: file.name, content_type: file.type, size: file.size });
    if (res.error !== undefined) {
      setUpload(null);
      setError(res.error);
      return;
    }
    try {
      await postToBucket(res.url, res.fields, file, (p) => setUpload({ name: file.name, progress: p }));
      const done = await finishUpload(res.id);
      if (done.error) throw new Error(done.error);
      setUpload(null);
      setCreative(`library_video:${res.id}`);
      router.refresh();
    } catch (err) {
      await cancelUpload(res.id);
      setUpload(null);
      setError(err instanceof Error ? err.message : "No se pudo subir el video.");
    }
  }

  function ask() {
    run(async () => {
      setError(null);
      const res = await proposeCampaigns({
        client_id: setup.clientId,
        objective,
        creative,
        daily_budget: parseAmount(budget),
        duration_days: days ? Math.round(Number(days)) || null : null,
        instructions,
      });
      if (res.error !== undefined) {
        setError(res.error);
        return;
      }
      setResult(res);
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge tone="neutral">Cuenta: {setup.adAccountName} ({setup.currency})</Badge>
        <Badge tone={setup.pageName ? "neutral" : "warning"}>Página: {setup.pageName ?? "sin elegir"}</Badge>
        <Badge tone={setup.instagram ? "neutral" : "warning"}>Instagram: {setup.instagram ? `@${setup.instagram}` : "sin elegir"}</Badge>
      </div>

      {!setup.canManageAds && (
        <Card className="flex items-start gap-3 border-warning/40 text-sm">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <div>
            <p className="font-medium text-text-primary">Falta el permiso para crear anuncios</p>
            <p className="text-text-muted">
              Podés pedir opciones igual, pero para crearlas hay que reconectar Facebook del cliente y aceptar &quot;Administrar anuncios&quot;.
            </p>
            <Link href={`/clients/${setup.clientId}?tab=metricas`} className="mt-1 inline-block font-medium text-accent hover:underline">
              Reconectar en Métricas
            </Link>
          </div>
        </Card>
      )}

      <Card className="flex flex-col gap-5">
        <div>
          <CardTitle>¿Qué querés lograr?</CardTitle>
          <div className="mt-3 flex flex-wrap gap-2">
            <Chip active={objective === null} onClick={() => setObjective(null)}>
              <Sparkles className="h-4 w-4" /> Que elija la IA
            </Chip>
            {setup.objectives.map((o) => (
              <Chip key={o.objective} active={objective === o.objective} disabled={!o.available} title={o.reason} onClick={() => setObjective(o.objective)}>
                {AD_OBJECTIVE_LABELS[o.objective]}
              </Chip>
            ))}
          </div>
          {setup.objectives.some((o) => !o.available) && (
            <p className="mt-2 text-xs text-text-muted">{setup.objectives.find((o) => !o.available)?.reason}</p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>¿Qué promocionamos?</CardTitle>
            <div className="flex items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-text-muted">
                <input type="checkbox" checked={onlyVideos} onChange={(e) => setOnlyVideos(e.target.checked)} />
                Solo videos
              </label>
              <Button type="button" variant="secondary" className="min-h-8 px-3 py-1 text-xs" onClick={() => fileRef.current?.click()} disabled={Boolean(upload)}>
                <Upload className="h-3.5 w-3.5" /> Subir video nuevo
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="video/mp4,video/quicktime,video/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void uploadVideo(f);
                }}
              />
            </div>
          </div>
          {upload && (
            <div className="mt-3 rounded-xl border border-border p-3 text-sm">
              <p className="truncate text-text-primary">Subiendo {upload.name}…</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-hover">
                <div className="h-full bg-accent transition-all" style={{ width: `${upload.progress}%` }} />
              </div>
            </div>
          )}
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            <button
              type="button"
              onClick={() => setCreative(null)}
              className={clsx(
                "flex aspect-[4/5] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center text-xs transition-colors",
                creative === null ? "border-accent bg-accent/10 text-accent" : "border-border text-text-muted hover:border-accent/50"
              )}
            >
              <Wand2 className="h-5 w-5" />
              Que elija la IA
            </button>
            {visible.map((c) => {
              const k = keyOf(c);
              const active = k === creative;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setCreative(k)}
                  title={c.label}
                  className={clsx(
                    "group relative aspect-[4/5] overflow-hidden rounded-xl border text-left transition-colors",
                    active ? "border-accent ring-2 ring-accent" : "border-border hover:border-accent/50"
                  )}
                >
                  <Thumb c={c} className="h-full w-full" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-1.5 text-[10px] leading-tight text-white">
                    {c.source === "library_video" ? c.label.replace(/^Video de la Biblioteca /, "") : c.label.split(":")[0]}
                  </span>
                  {active && (
                    <span className="absolute right-1.5 top-1.5 rounded-full bg-accent p-0.5 text-accent-fg">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {visible.length === 0 && (
            <p className="mt-2 text-xs text-text-muted">
              No hay {onlyVideos ? "videos" : "piezas"} para mostrar. Subí un video o sincronizá Instagram en Métricas.
            </p>
          )}
          {chosen && <p className="mt-2 text-xs text-text-muted">Elegido: {chosen.label}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={`Presupuesto diario (${setup.currency}, opcional)`}
            inputMode="decimal"
            placeholder={`Que lo recomiende la IA (mín. ${formatMoney(setup.minDailyBudget, setup.currency)})`}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
          <Input label="Duración en días (opcional)" inputMode="numeric" placeholder="Que la recomiende la IA" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} />
        </div>
        <Textarea
          label="Indicaciones para la IA (opcional)"
          rows={3}
          placeholder="Ej: promo 2x1 hasta el domingo, apuntar a Godoy Cruz y Luján, público de 25 a 45."
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />

        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={ask} disabled={pending || Boolean(upload)}>
            {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {result ? "Pedir otras opciones" : "Pedir opciones a la IA"}
          </Button>
          {pending && <span className="text-xs text-text-muted">La IA está mirando las métricas y armando las campañas… puede tardar un minuto.</span>}
        </div>
      </Card>

      {result && (
        <div ref={resultsRef} className="flex flex-col gap-4">
          {result.proposal.summary && (
            <Card className="text-sm text-text-primary">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-accent">
                <Sparkles className="h-3.5 w-3.5" /> Lectura de la IA
              </p>
              {result.proposal.summary}
            </Card>
          )}
          <div className="grid gap-4 xl:grid-cols-2">
            {result.proposal.options.map((o, i) => (
              <OptionCard
                key={`${result.proposalId}-${i}`}
                option={o}
                index={i}
                proposalId={result.proposalId}
                currency={result.proposal.currency}
                minDailyBudget={setup.minDailyBudget}
                canCreate={setup.canManageAds}
                onCreated={(id) => router.push(`/marketing/campanas/${id}`)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Chip({
  active,
  disabled,
  title,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        active ? "border-accent bg-accent/10 text-accent" : "border-border text-text-muted hover:border-accent/50 hover:text-text-primary"
      )}
    >
      {children}
    </button>
  );
}

function OptionCard({
  option,
  index,
  proposalId,
  currency,
  minDailyBudget,
  canCreate,
  onCreated,
}: {
  option: ProposalOption;
  index: number;
  proposalId: string;
  currency: string;
  minDailyBudget: number;
  canCreate: boolean;
  onCreated: (id: string) => void;
}) {
  const [budget, setBudget] = useState(String(option.daily_budget));
  const [days, setDays] = useState(String(option.duration_days));
  const [maxBudget, setMaxBudget] = useState(String(Math.round(option.daily_budget * 1.5)));
  const [autopilot, setAutopilot] = useState(true);
  const [greeting, setGreeting] = useState(option.whatsapp_greeting);
  const [link, setLink] = useState(option.link_url);
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useTransition();

  const daily = parseAmount(budget) ?? 0;
  const nDays = Math.max(1, Math.round(Number(days) || 0));
  const a = option.audience;
  const where = a.cities.length ? a.cities.map((c) => `${c.name} (+${c.radius_km} km)`).join(", ") : "Todo el país";
  const gender = a.gender === "men" ? "hombres" : a.gender === "women" ? "mujeres" : "todos";

  function create() {
    run(async () => {
      setError(null);
      const max = parseAmount(maxBudget) ?? daily;
      const res = await createFromOption({
        proposal_id: proposalId,
        option_index: index,
        daily_budget: daily,
        duration_days: nDays,
        max_daily_budget: max,
        autopilot,
        whatsapp_greeting: greeting,
        link_url: link,
      });
      if (res.error !== undefined) setError(res.error);
      else onCreated(res.id);
    });
  }

  return (
    <Card className={clsx("flex flex-col gap-4", index === 0 && "border-accent/50")}>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          {index === 0 && <Badge tone="accent">Recomendada</Badge>}
          <Badge tone="neutral">{AD_OBJECTIVE_LABELS[option.objective]}</Badge>
        </div>
        <h3 className="mt-2 text-base font-semibold text-text-primary">{option.name}</h3>
        <p className="mt-1 text-sm text-text-muted">{option.why}</p>
      </div>

      <div className="flex flex-col gap-3">
        {option.ads.map((ad, i) => (
          <div key={i} className="flex gap-3 rounded-xl border border-border p-2.5">
            <Thumb c={{ ...ad, isVideo: true }} className="h-24 w-[76px] shrink-0 rounded-lg" />
            <div className="min-w-0 text-sm">
              <p className="text-[11px] text-text-muted">
                {option.ads.length > 1 ? `Variante ${i + 1} · ` : ""}
                {AD_SOURCE_LABELS[ad.source]}
                {ad.permalink && (
                  <a href={ad.permalink} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-0.5 text-accent hover:underline">
                    ver <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </p>
              {ad.headline && <p className="font-medium text-text-primary">{ad.headline}</p>}
              <p className="line-clamp-4 whitespace-pre-line text-text-muted">{ad.primary_text}</p>
            </div>
          </div>
        ))}
        {option.ads.some((ad) => ad.source !== "library_video") && (
          <p className="text-[11px] text-text-muted">Las publicaciones existentes se promocionan con su texto original (conservan likes y comentarios).</p>
        )}
      </div>

      <div className="flex items-start gap-2 rounded-xl bg-surface-hover/60 p-3 text-sm">
        <Users className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" />
        <div>
          <p className="text-text-primary">{a.description}</p>
          <p className="text-xs text-text-muted">
            {where} · {a.age_min}–{a.age_max} años · {gender}
            {a.interests.length ? ` · intereses: ${a.interests.join(", ")}` : " · público abierto (Meta encuentra a quién mostrarle)"}
          </p>
        </div>
      </div>

      <div className="text-sm">
        <p className="text-text-primary">
          <span className="font-medium">Resultado esperado:</span> {option.expected_results}
        </p>
        <p className="mt-1 text-text-muted">
          <span className="font-medium">KPI:</span> {option.kpi}
        </p>
      </div>

      {option.objective === "whatsapp" && (
        <Input label="Mensaje que le aparece escrito al cliente en WhatsApp" value={greeting} onChange={(e) => setGreeting(e.target.value)} maxLength={300} />
      )}
      {option.objective === "traffic" && <Input label="Página de destino" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />}

      <div className="grid grid-cols-2 gap-3">
        <Input label={`Presupuesto diario (${currency})`} inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} />
        <Input label="Días" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} />
      </div>
      <p className="-mt-2 text-xs text-text-muted">
        Total aproximado: <span className="font-medium text-text-primary">{formatMoney(daily * nDays, currency)}</span> en {nDays} días
        {daily < minDailyBudget && <span className="text-danger"> · el mínimo diario es {formatMoney(minDailyBudget, currency)}</span>}
      </p>

      <div className="rounded-xl border border-border p-3">
        <label className="flex items-center gap-2 text-sm font-medium text-text-primary">
          <input type="checkbox" checked={autopilot} onChange={(e) => setAutopilot(e.target.checked)} className="h-4 w-4" />
          Piloto automático
        </label>
        <p className="mt-1 text-xs text-text-muted">
          Una vez activa, la IA la revisa todos los días: pausa los anuncios que rinden mal y sube o baja el presupuesto (de a poco) sin pasarse del tope. Cada cambio queda registrado y te avisa.
        </p>
        {autopilot && (
          <div className="mt-3 max-w-[220px]">
            <Input label={`Tope diario que puede usar (${currency})`} inputMode="decimal" value={maxBudget} onChange={(e) => setMaxBudget(e.target.value)} />
          </div>
        )}
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}
      <Button type="button" onClick={create} disabled={pending || !canCreate || daily <= 0}>
        {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        Crear en Meta (en pausa)
      </Button>
      <p className="-mt-2 text-center text-[11px] text-text-muted">No gasta nada hasta que la actives.</p>
    </Card>
  );
}
