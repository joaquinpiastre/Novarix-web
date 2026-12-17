"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, LoaderCircle, Pause, Play, Plus, Rocket, Save, Trash2 } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { formatAdMoney, PLATFORM_LABELS, type NormalizedMetrics } from "@/lib/adplatforms/types";
import {
  BIDDING_LABELS,
  BIDDINGS,
  draftProblems,
  GOAL_LABELS,
  GOALS,
  LIMITS,
  MATCH_LABELS,
  MATCH_TYPES,
  META_CTA_LABELS,
  META_CTAS,
  newKey,
  totalSpendOf,
  type CampaignDraft,
  type DraftKeyword,
  type DraftLocation,
  type GoogleDraft,
  type MetaDraft,
} from "@/lib/ads/draft";
import { V2_STATUS_LABELS, V2_STATUS_TONE } from "@/lib/ads/statusLabels";
import {
  activateV2Campaign,
  buildCampaign,
  deleteCampaignDraft,
  listLibraryCreatives,
  loadV2Metrics,
  pauseV2Campaign,
  saveCampaignDraft,
} from "../v2actions";

export interface V2View {
  id: string;
  client_id: string;
  client_name: string;
  platform: "meta" | "google";
  status: string;
  draft: CampaignDraft;
  currency: string;
  progress: string | null;
  last_error: string | null;
  account_name: string | null;
  external_campaign_id: string | null;
}

export interface V2Event {
  id: string;
  kind: string;
  message: string;
  created_at: string;
  actor_name: string | null;
}

type LibraryFile = { id: string; filename: string; kind: "image" | "video"; folder: string };

const dateTime = (s: string) =>
  new Date(s).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Mendoza" });

// ---------------------------------------------------------------------------
// Piezas chicas

function Counter({ value, max }: { value: string; max: number }) {
  const n = [...value].length;
  return <span className={clsx("text-[11px]", n > max ? "font-semibold text-danger" : "text-text-muted")}>{n}/{max}</span>;
}

function CountedInput({ label, value, max, onChange, disabled, placeholder }: { label: string; value: string; max: number; onChange: (v: string) => void; disabled: boolean; placeholder?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <Input label={label} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={placeholder} />
      <div className="text-right">
        <Counter value={value} max={max} />
      </div>
    </div>
  );
}

/** Lista de textos cortos (títulos, descripciones, textos destacados) con contador de caracteres. */
function TextList({ label, items, max, maxItems, onChange, disabled }: { label: string; items: string[]; max: number; maxItems: number; onChange: (v: string[]) => void; disabled: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-text-muted">
        {label} ({items.length}/{maxItems}, hasta {max} caracteres)
      </span>
      {items.map((t, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            className={clsx(
              "min-h-9 flex-1 rounded-lg border bg-surface px-2.5 text-sm text-text-primary outline-none focus:border-accent",
              [...t].length > max ? "border-danger" : "border-border"
            )}
            value={t}
            disabled={disabled}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
          />
          <Counter value={t} max={max} />
          {!disabled && (
            <button type="button" className="text-text-muted hover:text-danger" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Quitar">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ))}
      {!disabled && items.length < maxItems && (
        <button type="button" className="inline-flex w-fit items-center gap-1 text-xs text-accent hover:underline" onClick={() => onChange([...items, ""])}>
          <Plus className="h-3.5 w-3.5" /> Agregar
        </button>
      )}
    </div>
  );
}

function LocationsEditor({ items, onChange, disabled }: { items: DraftLocation[]; onChange: (v: DraftLocation[]) => void; disabled: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-text-muted">Zonas (ciudad + radio)</span>
      {items.map((l, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            className="min-h-9 flex-1 rounded-lg border border-border bg-surface px-2.5 text-sm text-text-primary outline-none focus:border-accent"
            value={l.name}
            disabled={disabled}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
          />
          <input
            type="number"
            min={1}
            max={80}
            className="min-h-9 w-20 rounded-lg border border-border bg-surface px-2.5 text-sm text-text-primary outline-none focus:border-accent"
            value={l.radius_km}
            disabled={disabled}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, radius_km: Math.min(80, Math.max(1, Math.round(Number(e.target.value) || 1))) } : x)))}
          />
          <span className="text-xs text-text-muted">km</span>
          {!disabled && items.length > 1 && (
            <button type="button" className="text-text-muted hover:text-danger" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Quitar zona">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ))}
      {!disabled && items.length < 10 && (
        <button type="button" className="inline-flex w-fit items-center gap-1 text-xs text-accent hover:underline" onClick={() => onChange([...items, { name: "", radius_km: 15 }])}>
          <Plus className="h-3.5 w-3.5" /> Agregar zona
        </button>
      )}
    </div>
  );
}

function KeywordsEditor({ label, items, onChange, disabled, max = 50 }: { label: string; items: DraftKeyword[]; onChange: (v: DraftKeyword[]) => void; disabled: boolean; max?: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-text-muted">
        {label} ({items.length})
      </span>
      {items.map((k, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            className={clsx(
              "min-h-9 flex-1 rounded-lg border bg-surface px-2.5 text-sm text-text-primary outline-none focus:border-accent",
              [...k.text].length > LIMITS.googleKeyword ? "border-danger" : "border-border"
            )}
            value={k.text}
            disabled={disabled}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
          />
          <select
            className="min-h-9 rounded-lg border border-border bg-surface px-2 text-sm text-text-primary"
            value={k.match}
            disabled={disabled}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, match: e.target.value as DraftKeyword["match"] } : x)))}
          >
            {MATCH_TYPES.map((m) => (
              <option key={m} value={m}>
                {MATCH_LABELS[m]}
              </option>
            ))}
          </select>
          {!disabled && (
            <button type="button" className="text-text-muted hover:text-danger" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Quitar">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ))}
      {!disabled && items.length < max && (
        <button type="button" className="inline-flex w-fit items-center gap-1 text-xs text-accent hover:underline" onClick={() => onChange([...items, { text: "", match: "PHRASE" }])}>
          <Plus className="h-3.5 w-3.5" /> Agregar
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Meta

function MetaEditor({ d, set, disabled, library }: { d: MetaDraft; set: (d: MetaDraft) => void; disabled: boolean; library: LibraryFile[] | null }) {
  const setAdset = (i: number, patch: Partial<MetaDraft["adsets"][number]>) => set({ ...d, adsets: d.adsets.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  return (
    <>
      <Card className="flex flex-col gap-3">
        <CardTitle>Destino</CardTitle>
        <div className="grid gap-3 sm:grid-cols-3">
          <Select label="Tipo" value={d.destination.type} disabled={disabled} onChange={(e) => set({ ...d, destination: { ...d.destination, type: e.target.value as "website" | "whatsapp" } })}>
            <option value="whatsapp">WhatsApp</option>
            <option value="website">Página web</option>
          </Select>
          {d.destination.type === "whatsapp" ? (
            <Input label="WhatsApp" value={d.destination.whatsapp} disabled={disabled} onChange={(e) => set({ ...d, destination: { ...d.destination, whatsapp: e.target.value } })} />
          ) : (
            <Input label="Landing" value={d.destination.url} disabled={disabled} onChange={(e) => set({ ...d, destination: { ...d.destination, url: e.target.value } })} />
          )}
        </div>
        {d.destination.type === "whatsapp" && (
          <p className="text-xs text-text-muted">Los anuncios abren WhatsApp con el número conectado a la página de Facebook del cliente.</p>
        )}
      </Card>

      {d.adsets.map((s, si) => (
        <Card key={s.key} className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Público {si + 1}</CardTitle>
            {!disabled && d.adsets.length > 1 && (
              <button type="button" className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-danger" onClick={() => set({ ...d, adsets: d.adsets.filter((_, j) => j !== si) })}>
                <Trash2 className="h-3.5 w-3.5" /> Quitar público
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <Input label="Nombre" value={s.name} disabled={disabled} onChange={(e) => setAdset(si, { name: e.target.value })} />
            </div>
            <Input label="Edad desde" type="number" min={18} max={65} value={s.age_min} disabled={disabled} onChange={(e) => setAdset(si, { age_min: Number(e.target.value) || 18 })} />
            <Input label="Edad hasta (65 = 65+)" type="number" min={18} max={65} value={s.age_max} disabled={disabled} onChange={(e) => setAdset(si, { age_max: Number(e.target.value) || 65 })} />
            <Select label="Género" value={s.gender} disabled={disabled} onChange={(e) => setAdset(si, { gender: e.target.value as "all" | "men" | "women" })}>
              <option value="all">Todos</option>
              <option value="women">Mujeres</option>
              <option value="men">Hombres</option>
            </Select>
            <div className="sm:col-span-3">
              <Input
                label="Intereses (separados por coma)"
                value={s.interests.join(", ")}
                disabled={disabled}
                onChange={(e) =>
                  setAdset(si, {
                    interests: e.target.value
                      .split(",")
                      .map((x) => x.trimStart())
                      .slice(0, 10),
                  })
                }
              />
            </div>
          </div>
          <LocationsEditor items={s.locations} disabled={disabled} onChange={(locations) => setAdset(si, { locations })} />

          {s.ads.map((ad, ai) => (
            <div key={ad.key} className="flex flex-col gap-3 rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[200px] flex-1">
                  <Input
                    label="Anuncio"
                    value={ad.name}
                    disabled={disabled}
                    onChange={(e) => setAdset(si, { ads: s.ads.map((x, j) => (j === ai ? { ...x, name: e.target.value } : x)) })}
                  />
                </div>
                <div className="min-w-[240px] flex-1">
                  <Select
                    label="Imagen o video (Biblioteca)"
                    value={ad.creative_file_id ?? ""}
                    disabled={disabled || !library}
                    onChange={(e) => setAdset(si, { ads: s.ads.map((x, j) => (j === ai ? { ...x, creative_file_id: e.target.value || null } : x)) })}
                  >
                    <option value="">{library ? (library.length ? "Elegí un archivo…" : "No hay imágenes ni videos en la Biblioteca") : "Cargando…"}</option>
                    {library?.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.kind === "video" ? "🎬" : "🖼️"} {f.folder ? `${f.folder}/` : ""}
                        {f.filename}
                      </option>
                    ))}
                  </Select>
                </div>
                {ad.creative_file_id && library?.find((f) => f.id === ad.creative_file_id)?.kind === "image" && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/files/content-files/${ad.creative_file_id}?inline=1`} alt="" className="h-16 w-16 rounded-lg border border-border object-cover" />
                )}
                {!disabled && s.ads.length > 1 && (
                  <button type="button" className="pb-2.5 text-text-muted hover:text-danger" onClick={() => setAdset(si, { ads: s.ads.filter((_, j) => j !== ai) })} aria-label="Quitar anuncio">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="grid gap-3 lg:grid-cols-3">
                {ad.variants.map((v, vi) => {
                  const setV = (patch: Partial<typeof v>) =>
                    setAdset(si, { ads: s.ads.map((x, j) => (j === ai ? { ...x, variants: x.variants.map((y, k) => (k === vi ? { ...y, ...patch } : y)) } : x)) });
                  return (
                    <div key={vi} className="flex flex-col gap-2 rounded-lg bg-bg/40 p-2.5">
                      <div className="flex items-center justify-between">
                        <Badge tone="accent">Variante {String.fromCharCode(65 + vi)}</Badge>
                        {!disabled && ad.variants.length > 1 && (
                          <button
                            type="button"
                            className="text-text-muted hover:text-danger"
                            onClick={() => setAdset(si, { ads: s.ads.map((x, j) => (j === ai ? { ...x, variants: x.variants.filter((_, k) => k !== vi) } : x)) })}
                            aria-label="Quitar variante"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <Textarea label="Texto principal" rows={5} value={v.primary_text} disabled={disabled} onChange={(e) => setV({ primary_text: e.target.value })} />
                        <div className="text-right">
                          <Counter value={v.primary_text} max={LIMITS.metaPrimaryText} />
                        </div>
                      </div>
                      <CountedInput label="Título" value={v.headline} max={LIMITS.metaHeadline} disabled={disabled} onChange={(headline) => setV({ headline })} />
                      <CountedInput label="Descripción" value={v.description} max={LIMITS.metaDescription} disabled={disabled} onChange={(description) => setV({ description })} />
                      <Select label="Botón" value={v.cta} disabled={disabled} onChange={(e) => setV({ cta: e.target.value as typeof v.cta })}>
                        {META_CTAS.map((c) => (
                          <option key={c} value={c}>
                            {META_CTA_LABELS[c]}
                          </option>
                        ))}
                      </Select>
                    </div>
                  );
                })}
              </div>
              {!disabled && ad.variants.length < 5 && (
                <button
                  type="button"
                  className="inline-flex w-fit items-center gap-1 text-xs text-accent hover:underline"
                  onClick={() => setAdset(si, { ads: s.ads.map((x, j) => (j === ai ? { ...x, variants: [...x.variants, { ...x.variants[x.variants.length - 1] }] } : x)) })}
                >
                  <Plus className="h-3.5 w-3.5" /> Agregar variante
                </button>
              )}
            </div>
          ))}
          {!disabled && s.ads.length < 5 && (
            <button
              type="button"
              className="inline-flex w-fit items-center gap-1 text-xs text-accent hover:underline"
              onClick={() => setAdset(si, { ads: [...s.ads, { ...s.ads[s.ads.length - 1], key: newKey("ad"), name: `Anuncio ${s.ads.length + 1}`, creative_file_id: null }] })}
            >
              <Plus className="h-3.5 w-3.5" /> Agregar anuncio
            </button>
          )}
        </Card>
      ))}
      {!disabled && d.adsets.length < 5 && (
        <button
          type="button"
          className="inline-flex w-fit items-center gap-1 text-sm text-accent hover:underline"
          onClick={() => set({ ...d, adsets: [...d.adsets, { ...d.adsets[d.adsets.length - 1], key: newKey("as"), name: `Público ${d.adsets.length + 1}` }] })}
        >
          <Plus className="h-4 w-4" /> Agregar público
        </button>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Google

function GoogleEditor({ d, set, disabled }: { d: GoogleDraft; set: (d: GoogleDraft) => void; disabled: boolean }) {
  const setGroup = (i: number, patch: Partial<GoogleDraft["ad_groups"][number]>) => set({ ...d, ad_groups: d.ad_groups.map((g, j) => (j === i ? { ...g, ...patch } : g)) });
  return (
    <>
      <Card className="flex flex-col gap-3">
        <CardTitle>Búsqueda</CardTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Página de destino" value={d.final_url} disabled={disabled} onChange={(e) => set({ ...d, final_url: e.target.value })} />
          <Select label="Estrategia de puja" value={d.bidding} disabled={disabled} onChange={(e) => set({ ...d, bidding: e.target.value as GoogleDraft["bidding"] })}>
            {BIDDINGS.map((b) => (
              <option key={b} value={b}>
                {BIDDING_LABELS[b]}
              </option>
            ))}
          </Select>
        </div>
        <LocationsEditor items={d.locations} disabled={disabled} onChange={(locations) => set({ ...d, locations })} />
        <KeywordsEditor label="Palabras clave negativas (toda la campaña)" items={d.negative_keywords} disabled={disabled} max={200} onChange={(negative_keywords) => set({ ...d, negative_keywords })} />
      </Card>

      {d.ad_groups.map((g, gi) => (
        <Card key={g.key} className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Grupo de anuncios {gi + 1}</CardTitle>
            {!disabled && d.ad_groups.length > 1 && (
              <button type="button" className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-danger" onClick={() => set({ ...d, ad_groups: d.ad_groups.filter((_, j) => j !== gi) })}>
                <Trash2 className="h-3.5 w-3.5" /> Quitar grupo
              </button>
            )}
          </div>
          <Input label="Nombre" value={g.name} disabled={disabled} onChange={(e) => setGroup(gi, { name: e.target.value })} />
          <KeywordsEditor label="Palabras clave" items={g.keywords} disabled={disabled} onChange={(keywords) => setGroup(gi, { keywords })} />
          <div className="grid gap-4 lg:grid-cols-2">
            <TextList label="Títulos" items={g.headlines} max={LIMITS.googleHeadline} maxItems={LIMITS.googleHeadlinesMax} disabled={disabled} onChange={(headlines) => setGroup(gi, { headlines })} />
            <div className="flex flex-col gap-3">
              <TextList
                label="Descripciones"
                items={g.descriptions}
                max={LIMITS.googleDescription}
                maxItems={LIMITS.googleDescriptionsMax}
                disabled={disabled}
                onChange={(descriptions) => setGroup(gi, { descriptions })}
              />
              <div className="grid grid-cols-2 gap-2">
                <CountedInput label="Ruta 1" value={g.path1} max={LIMITS.googlePath} disabled={disabled} onChange={(path1) => setGroup(gi, { path1 })} />
                <CountedInput label="Ruta 2" value={g.path2} max={LIMITS.googlePath} disabled={disabled} onChange={(path2) => setGroup(gi, { path2 })} />
              </div>
            </div>
          </div>
        </Card>
      ))}
      {!disabled && d.ad_groups.length < 10 && (
        <button
          type="button"
          className="inline-flex w-fit items-center gap-1 text-sm text-accent hover:underline"
          onClick={() => set({ ...d, ad_groups: [...d.ad_groups, { ...d.ad_groups[d.ad_groups.length - 1], key: newKey("ag"), name: `Grupo ${d.ad_groups.length + 1}` }] })}
        >
          <Plus className="h-4 w-4" /> Agregar grupo de anuncios
        </button>
      )}

      <Card className="flex flex-col gap-3">
        <CardTitle>Extensiones</CardTitle>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-text-muted">
            Vínculos a otras páginas ({d.sitelinks.length}/{LIMITS.sitelinksMax})
          </span>
          {d.sitelinks.map((s, i) => {
            const setS = (patch: Partial<typeof s>) => set({ ...d, sitelinks: d.sitelinks.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <div key={i} className="grid gap-2 rounded-lg bg-bg/40 p-2.5 sm:grid-cols-4">
                <CountedInput label="Texto" value={s.text} max={LIMITS.sitelinkText} disabled={disabled} onChange={(text) => setS({ text })} />
                <CountedInput label="Línea 1" value={s.description1} max={LIMITS.sitelinkDescription} disabled={disabled} onChange={(description1) => setS({ description1 })} />
                <CountedInput label="Línea 2" value={s.description2} max={LIMITS.sitelinkDescription} disabled={disabled} onChange={(description2) => setS({ description2 })} />
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <Input label="URL" value={s.url} disabled={disabled} onChange={(e) => setS({ url: e.target.value })} />
                  </div>
                  {!disabled && (
                    <button type="button" className="mt-7 text-text-muted hover:text-danger" onClick={() => set({ ...d, sitelinks: d.sitelinks.filter((_, j) => j !== i) })} aria-label="Quitar">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {!disabled && d.sitelinks.length < LIMITS.sitelinksMax && (
            <button
              type="button"
              className="inline-flex w-fit items-center gap-1 text-xs text-accent hover:underline"
              onClick={() => set({ ...d, sitelinks: [...d.sitelinks, { text: "", description1: "", description2: "", url: d.final_url }] })}
            >
              <Plus className="h-3.5 w-3.5" /> Agregar vínculo
            </button>
          )}
        </div>
        <TextList label="Textos destacados" items={d.callouts} max={LIMITS.callout} maxItems={LIMITS.calloutsMax} disabled={disabled} onChange={(callouts) => set({ ...d, callouts })} />
      </Card>
    </>
  );
}

// ---------------------------------------------------------------------------
// Métricas en vivo

function LiveMetrics({ id, currency }: { id: string; currency: string }) {
  const [data, setData] = useState<{ metrics: NormalizedMetrics | null; status: string | null; rejections: { adName: string; reason: string }[]; from: string; to: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    loadV2Metrics(id).then((r) => (r.error !== undefined ? setError(r.error) : setData(r)));
  }, [id]);

  if (error) return <Card className="text-sm text-danger">{error}</Card>;
  if (!data) return <Card className="text-sm text-text-muted">Consultando métricas en vivo…</Card>;
  const m = data.metrics;
  const results = m ? m.conversions + (m.messages ?? 0) : 0;
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle>Resultados en vivo</CardTitle>
        <span className="text-xs text-text-muted">
          {data.from.split("-").reverse().join("/")} al {data.to.split("-").reverse().join("/")}
        </span>
        {data.status && <Badge tone={data.status === "DISAPPROVED" ? "danger" : "neutral"}>{data.status}</Badge>}
      </div>
      {m ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Gasto", formatAdMoney(m.spend, currency)],
            ["Impresiones", m.impressions.toLocaleString("es-AR")],
            ["Clics", m.clicks.toLocaleString("es-AR")],
            ["CTR", m.ctr == null ? "—" : `${m.ctr.toLocaleString("es-AR")}%`],
            ["Resultados", results.toLocaleString("es-AR")],
            ["Costo por resultado", results > 0 ? formatAdMoney(m.spend / results, currency) : "—"],
            ["CPC", formatAdMoney(m.cpc, currency)],
            ["ROAS", m.roas == null ? "—" : `${m.roas}x`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-border bg-bg/40 px-3 py-2">
              <span className="block text-[11px] uppercase tracking-wider text-text-muted">{k}</span>
              <span className="num text-base font-semibold text-text-primary">{v}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-text-muted">Todavía sin datos de la plataforma.</p>
      )}
      {data.rejections.length > 0 && (
        <div className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm">
          <p className="flex items-center gap-1.5 font-medium text-danger">
            <AlertTriangle className="h-4 w-4" /> Anuncios rechazados
          </p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {data.rejections.map((r, i) => (
              <li key={i}>
                <span className="text-text-primary">{r.adName}</span>: <span className="text-text-muted">{r.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------

export function V2Campaign({
  campaign,
  events,
  bannedWords,
  canActivate,
}: {
  campaign: V2View;
  events: V2Event[];
  bannedWords: string[];
  canActivate: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<CampaignDraft>(campaign.draft);
  const [dirty, setDirty] = useState(false);
  const [library, setLibrary] = useState<LibraryFile[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, start] = useTransition();

  const editable = campaign.status === "draft" || campaign.status === "failed";
  const created = Boolean(campaign.external_campaign_id);
  const problems = useMemo(() => (editable ? draftProblems(draft, { bannedWords }) : []), [draft, bannedWords, editable]);
  const today = new Date().toISOString().slice(0, 10);
  const total = totalSpendOf(campaign.draft, today);

  useEffect(() => {
    if (campaign.platform === "meta" && editable) listLibraryCreatives(campaign.client_id).then((r) => setLibrary(r.error !== undefined ? [] : r.files));
  }, [campaign.client_id, campaign.platform, editable]);

  // Mientras se crea en la plataforma, se refresca solo.
  useEffect(() => {
    if (campaign.status !== "creating") return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [campaign.status, router]);

  const set = (d: CampaignDraft) => {
    setDraft(d);
    setDirty(true);
  };
  const act = (fn: () => Promise<{ error?: string }>, okText: string) =>
    start(async () => {
      setMsg(null);
      const res = await fn();
      if (res.error !== undefined) setMsg({ ok: false, text: res.error });
      else {
        setMsg({ ok: true, text: okText });
        setDirty(false);
        router.refresh();
      }
    });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent">{PLATFORM_LABELS[campaign.platform]}</Badge>
          <Badge tone={V2_STATUS_TONE[campaign.status] ?? "neutral"}>{V2_STATUS_LABELS[campaign.status] ?? campaign.status}</Badge>
          <Link href={`/clients/${campaign.client_id}?tab=pauta`} className="text-sm text-text-muted hover:text-text-primary">
            {campaign.client_name}
          </Link>
          {campaign.account_name && <span className="text-xs text-text-muted">· {campaign.account_name}</span>}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">{draft.name}</h1>
        {campaign.status === "creating" && (
          <p className="flex items-center gap-2 text-sm text-accent">
            <LoaderCircle className="h-4 w-4 animate-spin" /> Creando en {PLATFORM_LABELS[campaign.platform]}… {campaign.progress}
          </p>
        )}
        {campaign.status === "failed" && campaign.last_error && (
          <p className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
            No se pudo crear{campaign.progress ? ` (${campaign.progress})` : ""}: {campaign.last_error}. Corregí el borrador y volvé a intentar: lo que ya se creó no se duplica.
          </p>
        )}
        {campaign.status === "review" && (
          <p className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm text-text-primary">
            Creada en {PLATFORM_LABELS[campaign.platform]} <strong>en pausa</strong>: no gasta nada. {canActivate ? "Revisala en la plataforma y activala cuando esté lista." : "Un admin la tiene que activar."}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {editable && (
          <>
            <Button variant="secondary" disabled={pending || !dirty} onClick={() => act(() => saveCampaignDraft(campaign.id, draft), "Borrador guardado.")}>
              <span className="inline-flex items-center gap-1.5">
                <Save className="h-4 w-4" /> Guardar borrador
              </span>
            </Button>
            <Button
              disabled={pending || problems.length > 0}
              title={problems.length ? "Corregí los problemas de la lista primero." : undefined}
              onClick={() => act(() => buildCampaign(campaign.id, draft), `Creando en ${PLATFORM_LABELS[campaign.platform]} (en pausa)…`)}
            >
              <span className="inline-flex items-center gap-1.5">
                <Rocket className="h-4 w-4" /> {campaign.status === "failed" ? "Reintentar" : "Crear en plataforma"} (en pausa)
              </span>
            </Button>
            {!created && (
              <Button
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  if (!confirm("¿Borrar este borrador?")) return;
                  start(async () => {
                    const res = await deleteCampaignDraft(campaign.id);
                    if (res.error !== undefined) setMsg({ ok: false, text: res.error });
                    else router.push(`/clients/${campaign.client_id}?tab=pauta`);
                  });
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Trash2 className="h-4 w-4" /> Borrar
                </span>
              </Button>
            )}
          </>
        )}
        {(campaign.status === "review" || campaign.status === "paused") && canActivate && (
          <Button disabled={pending} onClick={() => setConfirmOpen(true)}>
            <span className="inline-flex items-center gap-1.5">
              <Play className="h-4 w-4" /> {campaign.status === "review" ? "Activar" : "Reanudar"}
            </span>
          </Button>
        )}
        {campaign.status === "active" && (
          <Button variant="secondary" disabled={pending} onClick={() => act(() => pauseV2Campaign(campaign.id), "Campaña pausada.")}>
            <span className="inline-flex items-center gap-1.5">
              <Pause className="h-4 w-4" /> Pausar
            </span>
          </Button>
        )}
      </div>
      {msg && <p className={msg.ok ? "text-sm text-success" : "text-sm text-danger"}>{msg.text}</p>}

      {editable && (
        <Card className={clsx("flex flex-col gap-1.5 text-sm", problems.length ? "border-warning/40" : "border-success/40")}>
          {problems.length ? (
            <>
              <p className="flex items-center gap-1.5 font-medium text-warning">
                <AlertTriangle className="h-4 w-4" /> Antes de crearla hay que corregir:
              </p>
              <ul className="list-disc pl-5 text-text-primary">
                {problems.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="flex items-center gap-1.5 text-success">
              <CheckCircle2 className="h-4 w-4" /> Lista para crear en la plataforma (queda en pausa).
            </p>
          )}
        </Card>
      )}

      {created && <LiveMetrics id={campaign.id} currency={campaign.currency} />}

      <Card className="flex flex-col gap-3">
        <CardTitle>Campaña</CardTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Nombre" value={draft.name} disabled={!editable} onChange={(e) => set({ ...draft, name: e.target.value })} />
          <Select label="Objetivo" value={draft.goal} disabled={!editable} onChange={(e) => set({ ...draft, goal: e.target.value as CampaignDraft["goal"] })}>
            {GOALS.map((g) => (
              <option key={g} value={g}>
                {GOAL_LABELS[g]}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <Select
            label="Presupuesto"
            value={draft.budget.mode}
            disabled={!editable}
            onChange={(e) => set({ ...draft, budget: { ...draft.budget, mode: e.target.value as "daily" | "total" } })}
          >
            <option value="daily">Diario</option>
            <option value="total">Total</option>
          </Select>
          <Input
            label={`Monto (${campaign.currency})`}
            type="number"
            min={1}
            value={draft.budget.amount}
            disabled={!editable}
            onChange={(e) => set({ ...draft, budget: { ...draft.budget, amount: Number(e.target.value) || 0 } })}
          />
          <Input label="Desde" type="date" value={draft.start_date} disabled={!editable} onChange={(e) => set({ ...draft, start_date: e.target.value })} />
          <Input label="Hasta" type="date" value={draft.end_date ?? ""} disabled={!editable} onChange={(e) => set({ ...draft, end_date: e.target.value || null })} />
        </div>
        <p className="text-xs text-text-muted">
          Gasto máximo: <span className="font-medium text-text-primary">{totalSpendOf(draft) != null ? formatAdMoney(totalSpendOf(draft), campaign.currency) : "sin fecha de fin"}</span>
          {campaign.platform === "google" && " · Google trabaja con presupuesto diario; el panel la pausa al llegar a la fecha de fin o al total."}
        </p>
        <Textarea label="Estrategia" rows={4} value={draft.strategy} disabled={!editable} onChange={(e) => set({ ...draft, strategy: e.target.value })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Textarea label="KPI a mirar" rows={2} value={draft.kpi} disabled={!editable} onChange={(e) => set({ ...draft, kpi: e.target.value })} />
          <Textarea label="Resultados esperados" rows={2} value={draft.expected_results} disabled={!editable} onChange={(e) => set({ ...draft, expected_results: e.target.value })} />
        </div>
      </Card>

      {draft.platform === "meta" ? (
        <MetaEditor d={draft} set={set} disabled={!editable} library={library} />
      ) : (
        <GoogleEditor d={draft} set={set} disabled={!editable} />
      )}

      {events.length > 0 && (
        <Card className="flex flex-col gap-2">
          <CardTitle>Historial</CardTitle>
          <ul className="flex flex-col gap-2 text-sm">
            {events.map((e) => (
              <li key={e.id} className="flex flex-col">
                <span className={e.kind === "error" ? "text-danger" : "text-text-primary"}>{e.message}</span>
                <span className="text-xs text-text-muted">
                  {e.actor_name ?? "Sistema"} · {dateTime(e.created_at)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="flex flex-col gap-4 p-5">
          <DialogTitle className="text-lg font-semibold text-text-primary">¿Activar la campaña?</DialogTitle>
          <div className="flex flex-col gap-2 text-sm text-text-primary">
            <p>
              <strong>{campaign.draft.name}</strong> empieza a gastar en {PLATFORM_LABELS[campaign.platform]} apenas la actives.
            </p>
            <div className="rounded-xl border border-border bg-bg/40 p-3">
              <p>
                Presupuesto {campaign.draft.budget.mode === "daily" ? "diario" : "total"}: <strong>{formatAdMoney(campaign.draft.budget.amount, campaign.currency)}</strong>
              </p>
              <p>
                Gasto total máximo hasta el fin:{" "}
                <strong className="text-base">{total != null ? formatAdMoney(total, campaign.currency) : "sin fecha de fin (gasta el diario hasta pausarla)"}</strong>
              </p>
              {campaign.draft.end_date && <p className="text-xs text-text-muted">Termina el {campaign.draft.end_date.split("-").reverse().join("/")}.</p>}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={pending}
              onClick={() => {
                setConfirmOpen(false);
                act(() => activateV2Campaign(campaign.id, total), "Campaña activada.");
              }}
            >
              Sí, activar y empezar a gastar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
