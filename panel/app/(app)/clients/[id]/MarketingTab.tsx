"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { CalendarDays, Plus } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { formatCurrency } from "@/lib/utils/currency";
import { formatDate } from "@/lib/utils/dates";
import {
  CAMPAIGN_STATUS_LABELS,
  CONTENT_STATUS_LABELS,
  CONTENT_STATUS_ORDER,
  MARKETING_PLAN_STATUS_LABELS,
  type Campaign,
  type CampaignStatus,
  type ContentItem,
  type ContentStatus,
  type MarketingPlan,
  type Profile,
} from "@/lib/types/domain";
import { CHECKLIST_ITEMS } from "@/lib/marketing/checklist";
import type { AiMarketingPlan } from "@/lib/marketing/aiPlanSchema";
import { AiPlanForm, AiPlanView } from "./AiPlan";
import { CONTENT_ASSIGNABLE_ROLES, formatLabel, networkLabel } from "@/lib/marketing/content";
import { ContentItemDialog } from "@/components/content/ContentItemDialog";
import {
  createCampaign,
  createMarketingPlan,
  saveBrandKit,
  toggleChecklistItem,
  updateCampaignStatus,
  updateContentStatus,
  updateMarketingPlanStatus,
  type ActionState,
  activateMarketingPlan,
  deleteMarketingPlan,
} from "./marketingActions";
import type { ContentCommentRow, DeliverableProgress } from "./page";
import type { BrandKit } from "@/lib/types/domain";

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className="mt-1">
      {pending ? pendingLabel : label}
    </Button>
  );
}

export interface PlanSummary {
  id: string;
  status: MarketingPlan["status"];
  period_start: string;
  period_end: string;
  created_at: string;
}

const PLAN_TONE: Record<MarketingPlan["status"], "success" | "neutral" | "accent" | "warning"> = {
  active: "success",
  approved: "accent",
  draft: "neutral",
  closed: "warning",
};

/** Todos los planes del cliente: aprobar, activar o eliminar (ej. borradores duplicados). */
function PlansList({ clientId, plans, currentId, canApprove }: { clientId: string; plans: PlanSummary[]; currentId: string | null; canApprove: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (plans.length <= 1) return null;
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
      router.refresh();
    });
  return (
    <div className="mt-5 border-t border-border pt-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">Todos los planes ({plans.length})</p>
      <ul className="mt-2 divide-y divide-border">
        {plans.map((p) => (
          <li key={p.id} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm">
              <Badge tone={PLAN_TONE[p.status]}>{MARKETING_PLAN_STATUS_LABELS[p.status]}</Badge>
              <span className="text-text-primary">
                {formatDate(p.period_start)} – {formatDate(p.period_end)}
              </span>
              {p.id === currentId && <span className="text-xs text-text-muted">(el que se muestra arriba)</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {canApprove && p.status !== "active" && (
                <Button variant="secondary" disabled={pending} onClick={() => run(() => activateMarketingPlan(p.id, clientId))}>
                  Activar
                </Button>
              )}
              <Button
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  if (!confirm(`¿Eliminar el plan ${formatDate(p.period_start)} – ${formatDate(p.period_end)}? Las piezas de contenido no se borran.`)) return;
                  run(() => deleteMarketingPlan(p.id, clientId));
                }}
              >
                Eliminar
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      <p className="mt-2 text-xs text-text-muted">Activar un plan cierra el que estaba en ejecución: hay un solo plan vigente por cliente.</p>
    </div>
  );
}

function PlanCard({
  clientId,
  plan,
  deliverables,
  canApprove,
  allPlans,
}: {
  clientId: string;
  plan: MarketingPlan | null;
  deliverables: DeliverableProgress[];
  canApprove: boolean;
  allPlans: PlanSummary[];
}) {
  const [showForm, setShowForm] = useState(!plan);
  const [state, formAction] = useFormState<ActionState, FormData>(createMarketingPlan, {});
  const [rows, setRows] = useState(1);
  const [justCreated, setJustCreated] = useState(false);
  const [mode, setMode] = useState<"ai" | "manual">("ai");

  // Al crear: se cierra el formulario y se avisa (antes quedaba abierto y parecia que no habia pasado nada).
  useEffect(() => {
    if (state.createdId) {
      setShowForm(false);
      setJustCreated(true);
      setRows(1);
    }
  }, [state.createdId]);

  if (plan && !showForm) {
    return (
      <Card>
        {justCreated && (
          <p className="mb-3 rounded-xl bg-success/10 px-3 py-2 text-sm text-success">
            Plan creado como borrador. Revisalo y tocá “Activar” para que pase a ser el vigente.
          </p>
        )}
        <div className="flex items-center justify-between">
          <CardTitle>Plan de marketing vigente</CardTitle>
          <div className="flex items-center gap-2">
            <Badge tone={plan.status === "active" ? "success" : plan.status === "draft" ? "neutral" : "accent"}>
              {MARKETING_PLAN_STATUS_LABELS[plan.status]}
            </Badge>
            <Button variant="ghost" onClick={() => setShowForm(true)}>
              Nuevo plan
            </Button>
          </div>
        </div>
        <p className="mt-2 text-xs text-text-muted">
          {formatDate(plan.period_start)} – {formatDate(plan.period_end)}
        </p>
        {plan.ai_plan ? (
          <AiPlanView
            plan={plan.ai_plan as AiMarketingPlan}
            planId={plan.id}
            clientId={clientId}
            status={plan.status}
            calendarCreated={Boolean(plan.calendar_created_at)}
            calendarItems={(plan.calendar_items as Record<string, string> | undefined) ?? {}}
            canActivate={canApprove}
          />
        ) : (
          plan.objectives && <p className="mt-3 whitespace-pre-line text-sm text-text-primary">{plan.objectives}</p>
        )}
        {plan.budget_ads != null && (
          <p className="mt-2 text-sm text-text-muted">
            Presupuesto de pauta: <span className="text-text-primary">{formatCurrency(plan.budget_ads)}</span>
          </p>
        )}
        {deliverables.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              Entregables comprometidos
            </p>
            <ul className="mt-2 space-y-1.5">
              {deliverables.map((d) => (
                <li key={d.format} className="flex items-center gap-3 text-sm">
                  <span className="w-28 shrink-0 text-text-primary">{d.format}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-hover">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${Math.min(100, (d.delivered / d.committed) * 100)}%` }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right text-xs text-text-muted">
                    {d.delivered}/{d.committed}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <PlansList clientId={clientId} plans={allPlans} currentId={plan.id} canApprove={canApprove} />
        {canApprove && plan.status === "draft" && (
          <form action={updateMarketingPlanStatus} className="mt-4">
            <input type="hidden" name="id" value={plan.id} />
            <input type="hidden" name="client_id" value={clientId} />
            <input type="hidden" name="status" value="approved" />
            <Button type="submit" variant="secondary">
              Aprobar plan
            </Button>
          </form>
        )}
      </Card>
    );
  }

  return (
    <Card>
      <CardTitle>{plan ? "Nuevo plan de marketing" : "Crear plan de marketing"}</CardTitle>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setMode("ai")}
          className={`rounded-full px-3 py-1.5 text-xs font-medium ${mode === "ai" ? "bg-accent text-accent-fg" : "bg-surface-hover text-text-muted hover:text-text-primary"}`}
        >
          ✨ Armarlo con IA (recomendado)
        </button>
        <button
          type="button"
          onClick={() => setMode("manual")}
          className={`rounded-full px-3 py-1.5 text-xs font-medium ${mode === "manual" ? "bg-accent text-accent-fg" : "bg-surface-hover text-text-muted hover:text-text-primary"}`}
        >
          Cargarlo a mano
        </button>
      </div>
      {mode === "ai" ? (
        <>
          <AiPlanForm
            clientId={clientId}
            onDone={() => {
              setShowForm(false);
              setJustCreated(true);
            }}
          />
          {plan && (
            <Button type="button" variant="ghost" className="mt-2" onClick={() => setShowForm(false)}>
              Cancelar
            </Button>
          )}
        </>
      ) : (
      <form action={formAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="client_id" value={clientId} />
          <Input label="Desde" name="period_start" type="date" required />
          <Input label="Hasta" name="period_end" type="date" required />
          <Input label="Presupuesto de pauta (opcional)" name="budget_ads" type="number" min={0} step="0.01" />
          <Input label="Canales (separados por coma)" name="channels" placeholder="Instagram, Google Ads" />
          <div className="sm:col-span-2">
            <Textarea label="Objetivos" name="objectives" rows={2} />
          </div>
          <div className="sm:col-span-2">
            <Textarea label="Público objetivo" name="target_audience" rows={2} />
          </div>
          <div className="sm:col-span-2">
            <Textarea label="Propuesta de valor" name="value_proposition" rows={2} />
          </div>
          <div className="sm:col-span-2">
            <p className="text-sm font-medium text-text-primary">Entregables comprometidos</p>
            <div className="mt-2 flex flex-col gap-2">
              {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="flex gap-2">
                  <Input name="deliverable_format" placeholder="Formato (ej: post)" className="flex-1" />
                  <Input
                    name="deliverable_committed"
                    type="number"
                    min={0}
                    placeholder="Cantidad"
                    className="w-32"
                  />
                </div>
              ))}
            </div>
            <Button type="button" variant="ghost" className="mt-2" onClick={() => setRows((r) => r + 1)}>
              <Plus size={14} /> Agregar entregable
            </Button>
          </div>
          {state.error && <p className="text-sm text-danger sm:col-span-2">{state.error}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <SubmitButton label="Crear plan" pendingLabel="Creando…" />
            {plan && (
              <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>
                Cancelar
              </Button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}

function ChecklistCard({
  clientId,
  completed,
  opportunities,
}: {
  clientId: string;
  completed: Set<string>;
  opportunities: string[];
}) {
  const score = completed.size;
  const total = CHECKLIST_ITEMS.length;

  return (
    <Card>
      <div className="flex items-center justify-between">
        <CardTitle>Diagnóstico</CardTitle>
        <span className="text-sm font-medium text-text-primary">
          {score}/{total}
        </span>
      </div>
      <ul className="mt-3 divide-y divide-border">
        {CHECKLIST_ITEMS.map((item) => {
          const checked = completed.has(item.key);
          return (
            <li key={item.key} className="flex items-center justify-between gap-3 py-2">
              <label className="flex flex-1 items-center gap-2 text-sm text-text-primary">
                <input
                  type="checkbox"
                  defaultChecked={checked}
                  className="h-4 w-4 accent-accent"
                  onChange={(e) => {
                    const fd = new FormData();
                    fd.set("client_id", clientId);
                    fd.set("item_key", item.key);
                    fd.set("completed", String(e.target.checked));
                    toggleChecklistItem(fd);
                  }}
                />
                {item.label}
              </label>
            </li>
          );
        })}
      </ul>
      {opportunities.length > 0 && (
        <div className="mt-4 rounded-xl border border-accent/30 bg-accent/10 p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Oportunidades de venta
          </p>
          <p className="mt-1 text-sm text-text-primary">{opportunities.join(" · ")}</p>
        </div>
      )}
    </Card>
  );
}

function CampaignsCard({ clientId, campaigns }: { clientId: string; campaigns: Campaign[] }) {
  const [showForm, setShowForm] = useState(false);
  const [state, formAction] = useFormState<ActionState, FormData>(createCampaign, {});

  return (
    <Card>
      <div className="flex items-center justify-between">
        <CardTitle>Campañas</CardTitle>
        <Button variant="secondary" onClick={() => setShowForm((v) => !v)}>
          <Plus size={16} />
          {showForm ? "Cerrar" : "Nueva campaña"}
        </Button>
      </div>

      {showForm && (
        <form action={formAction} className="mt-4 grid gap-4 rounded-xl border border-border bg-surface-hover p-4 sm:grid-cols-2">
          <input type="hidden" name="client_id" value={clientId} />
          <Input label="Nombre" name="name" required />
          <Select label="Canal" name="channel" required defaultValue="meta">
            <option value="meta">Meta (Instagram/Facebook)</option>
            <option value="google">Google Ads</option>
            <option value="other">Otro</option>
          </Select>
          <Input label="Objetivo" name="objective" />
          <Input label="Presupuesto" name="budget" type="number" min={0} step="0.01" />
          <Input label="Desde" name="start_date" type="date" />
          <Input label="Hasta" name="end_date" type="date" />
          {state.error && <p className="text-sm text-danger sm:col-span-2">{state.error}</p>}
          <div className="sm:col-span-2">
            <SubmitButton label="Crear campaña" pendingLabel="Creando…" />
          </div>
        </form>
      )}

      {campaigns.length === 0 ? (
        <p className="mt-3 text-sm text-text-muted">Sin campañas cargadas.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {campaigns.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium text-text-primary">{c.name}</p>
                <p className="text-xs text-text-muted">
                  {c.channel} {c.budget ? `· ${formatCurrency(c.budget)}` : ""}
                </p>
              </div>
              <form
                action={(fd) => {
                  fd.set("client_id", clientId);
                  updateCampaignStatus(fd);
                }}
              >
                <input type="hidden" name="id" value={c.id} />
                <select
                  name="status"
                  defaultValue={c.status}
                  onChange={(e) => e.currentTarget.form?.requestSubmit()}
                  className="rounded-xl border border-border bg-surface px-2 py-1 text-xs text-text-primary"
                >
                  {(Object.entries(CAMPAIGN_STATUS_LABELS) as [CampaignStatus, string][]).map(
                    ([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    )
                  )}
                </select>
              </form>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ContentCalendar({
  clientId,
  clientName,
  items,
  assignable,
  comments,
  canUseAi,
}: {
  clientId: string;
  clientName: string;
  items: ContentItem[];
  assignable: Pick<Profile, "id" | "full_name" | "role">[];
  comments: ContentCommentRow[];
  canUseAi: boolean;
}) {
  const commentsByItem = new Map<string, ContentCommentRow[]>();
  for (const c of comments) {
    const list = commentsByItem.get(c.entity_id) ?? [];
    list.push(c);
    commentsByItem.set(c.entity_id, list);
  }
  const [dialogItem, setDialogItem] = useState<ContentItem | null | undefined>(undefined);
  const marketers = assignable
    .filter((p) => CONTENT_ASSIGNABLE_ROLES.includes(p.role))
    .map((p) => ({ id: p.id, name: p.full_name }));

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Contenido</CardTitle>
        <div className="flex gap-2">
          <Link href={`/calendar?client=${clientId}`} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-text-muted hover:text-text-primary">
            <CalendarDays size={15} />
            Ver en calendario
          </Link>
          <Button variant="secondary" onClick={() => setDialogItem(null)}>
            <Plus size={16} />
            Nueva pieza
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 overflow-x-auto pb-2 lg:grid-cols-7">
        {CONTENT_STATUS_ORDER.map((status) => (
          <div key={status} className="min-w-[180px]">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              {CONTENT_STATUS_LABELS[status]}
            </p>
            <div className="mt-2 flex flex-col gap-2">
              {items
                .filter((i) => i.status === status)
                .map((item) => (
                  <div key={item.id} className="rounded-xl border border-border bg-surface-hover p-2.5">
                    <button type="button" onClick={() => setDialogItem(item)} className="w-full text-left">
                      <p className="text-xs font-medium text-text-primary hover:text-accent">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-text-muted">
                        {formatLabel(item.format)} · {(item.channels?.length ? item.channels : [item.channel]).map(networkLabel).join(", ")}
                      </p>
                      {item.recording_at && (
                        <p className="mt-0.5 text-[11px] text-text-muted">Grabación: {formatDate(item.recording_at)}</p>
                      )}
                      {item.scheduled_at && (
                        <p className="mt-0.5 text-[11px] text-text-muted">Publicación: {formatDate(item.scheduled_at)}</p>
                      )}
                    </button>
                    {(commentsByItem.get(item.id) ?? []).length > 0 && (
                      <details className="mt-1.5">
                        <summary className="cursor-pointer text-[11px] text-accent">
                          {(commentsByItem.get(item.id) ?? []).length} comentario(s)
                        </summary>
                        <ul className="mt-1 flex flex-col gap-1">
                          {(commentsByItem.get(item.id) ?? []).map((c) => (
                            <li key={c.id} className="rounded bg-surface p-1.5 text-[11px] text-text-primary">
                              <span className={c.from_client ? "font-semibold text-accent" : "font-semibold"}>
                                {c.author_name}
                                {c.from_client ? " (cliente)" : ""}:
                              </span>{" "}
                              {c.body}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <select
                      defaultValue={item.status}
                      onChange={(e) => {
                        const fd = new FormData();
                        fd.set("id", item.id);
                        fd.set("client_id", clientId);
                        fd.set("status", e.target.value);
                        updateContentStatus(fd);
                      }}
                      className="mt-2 w-full rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text-primary"
                    >
                      {CONTENT_STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>
                          {CONTENT_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
            </div>
          </div>
        ))}
      </div>

      <ContentItemDialog
        open={dialogItem !== undefined}
        onOpenChange={(open) => !open && setDialogItem(undefined)}
        item={dialogItem ?? null}
        defaults={{ client_id: clientId }}
        clients={[{ id: clientId, name: clientName }]}
        marketers={marketers}
        canUseAi={canUseAi}
      />
    </Card>
  );
}

function BrandKitCard({ clientId, brandKit }: { clientId: string; brandKit: BrandKit | null }) {
  const [state, formAction] = useFormState<ActionState, FormData>(saveBrandKit, {});

  return (
    <Card>
      <CardTitle>Kit y ficha de marca</CardTitle>
      <p className="mt-1 text-xs text-text-muted">La IA usa esta ficha siempre: campañas, reportes, ideas y contenido. El rubro se carga en Resumen.</p>
      <form action={formAction} className="mt-4 grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="client_id" value={clientId} />
        <Input label="Logo (link)" name="logo_url" defaultValue={brandKit?.logo_url ?? ""} />
        <Input
          label="Paleta de colores"
          name="color_palette"
          placeholder="#7b2ff7, #a855f7"
          defaultValue={brandKit?.color_palette ?? ""}
        />
        <Input label="Tipografías" name="fonts" defaultValue={brandKit?.fonts ?? ""} />
        <Input label="Canva (link)" name="canva_url" defaultValue={brandKit?.canva_url ?? ""} />
        <div className="sm:col-span-2">
          <Textarea
            label="Tono de voz"
            name="tone_of_voice"
            rows={2}
            defaultValue={brandKit?.tone_of_voice ?? ""}
          />
        </div>
        <Input
          label="Referencias (link)"
          name="references_url"
          defaultValue={brandKit?.references_url ?? ""}
        />
        <div className="sm:col-span-2">
          <Textarea label="Público ideal" name="ideal_audience" rows={2} placeholder="Ej: mujeres de 28 a 50 de San Rafael que remodelan su casa" defaultValue={brandKit?.ideal_audience ?? ""} />
        </div>
        <Textarea label="Productos o servicios estrella" name="star_products" rows={2} defaultValue={brandKit?.star_products ?? ""} />
        <Textarea label="Diferenciales" name="differentiators" rows={2} placeholder="Ej: entrega en 48 h, 12 cuotas sin interés" defaultValue={brandKit?.differentiators ?? ""} />
        <Textarea
          label="Palabras prohibidas (separadas por coma)"
          name="banned_words"
          rows={2}
          placeholder="Ej: barato, oferta imperdible"
          defaultValue={(brandKit?.banned_words ?? []).join(", ")}
        />
        <Textarea
          label="Resultados históricos de pauta"
          name="historical_results"
          rows={2}
          placeholder="Ej: WhatsApp a $700 por conversación en 2025; búsqueda en Google con CPA de $3.000"
          defaultValue={brandKit?.historical_results ?? ""}
        />
        {state.error && <p className="text-sm text-danger sm:col-span-2">{state.error}</p>}
        <div className="sm:col-span-2">
          <SubmitButton label="Guardar" pendingLabel="Guardando…" />
        </div>
      </form>
    </Card>
  );
}

export function MarketingTab({
  clientId,
  plan,
  allPlans = [],
  deliverables,
  checklistCompleted,
  opportunities,
  campaigns,
  contentItems,
  brandKit,
  assignable,
  canApprovePlan,
  comments,
  clientName,
  canUseAi,
}: {
  clientId: string;
  plan: MarketingPlan | null;
  allPlans?: PlanSummary[];
  deliverables: DeliverableProgress[];
  checklistCompleted: Set<string>;
  opportunities: string[];
  campaigns: Campaign[];
  contentItems: ContentItem[];
  brandKit: BrandKit | null;
  assignable: Pick<Profile, "id" | "full_name" | "role">[];
  canApprovePlan: boolean;
  comments: ContentCommentRow[];
  clientName: string;
  canUseAi: boolean;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <PlanCard clientId={clientId} plan={plan} deliverables={deliverables} canApprove={canApprovePlan} allPlans={allPlans} />
        <ChecklistCard clientId={clientId} completed={checklistCompleted} opportunities={opportunities} />
      </div>
      <ContentCalendar
        clientId={clientId}
        clientName={clientName}
        items={contentItems}
        assignable={assignable}
        comments={comments}
        canUseAi={canUseAi}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <CampaignsCard clientId={clientId} campaigns={campaigns} />
        <BrandKitCard clientId={clientId} brandKit={brandKit} />
      </div>
    </div>
  );
}
