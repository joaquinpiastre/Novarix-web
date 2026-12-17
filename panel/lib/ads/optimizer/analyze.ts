import "server-only";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { query, queryOne } from "@/lib/db";
import { log } from "@/lib/log";
import { AI_FALLBACK, AI_MODEL, getAiClient, isAiConfigured } from "@/lib/ai/client";
import { buildClientContext } from "@/lib/ai/clientContext";
import { recordAiUsage } from "@/lib/usage/record";
import { notifyMany } from "@/lib/notifications/create";
import { listClientAdAccounts, markAccountStatus, panelCampaignExternalIds } from "@/lib/adplatforms/accounts";
import { platformErrorText } from "@/lib/adplatforms/dashboard";
import { formatAdMoney, PLATFORM_LABELS } from "@/lib/adplatforms/types";
import { collectAccount, type AccountSnapshot } from "./collect";
import { defaultMinSpend, evaluateRules, REC_KIND_LABELS, results, type RecProposal } from "./rules";
import { autopilotAllows, daysLeftInMonth } from "./guardrails";
import { applyRecommendation, REC_COLUMNS, type RecommendationRow } from "./apply";
import { adsTeam, computeAdsAlerts, syncAdsAlerts } from "./alerts";
import { getAdsSettings, isGlobalKillOn } from "./settings";

// "Analizar campañas": lee en vivo 3/7/14 días de cada cuenta del cliente,
// corre las reglas fijas, guarda las recomendaciones (sin duplicar las que
// siguen pendientes), pide a Claude que las explique en lenguaje simple,
// actualiza las alertas y, si el piloto automático está encendido, aplica
// las que pasan los límites.

const explainSchema = z.object({
  summary: z.string().describe("Resumen del estado de la pauta en 2 a 4 oraciones, en lenguaje simple. Español rioplatense."),
  explanations: z
    .array(z.object({ index: z.number().describe("Número de la recomendación"), text: z.string().describe("Por qué conviene, en 1-2 oraciones simples, para alguien que no sabe de pauta.") }))
    .describe("Una explicación por cada recomendación de la lista."),
  suggestions: z.array(z.string()).describe("Hasta 4 ideas extra que no son acciones automáticas (públicos, creativos, mensajes, landing)."),
});

const SYSTEM = `Sos el analista de pauta de Novarix, una agencia de marketing de San Rafael, Mendoza.
Recibís las métricas en vivo de Meta Ads y Google Ads de un cliente y una lista de recomendaciones que ya decidieron reglas fijas.
Tu trabajo: explicar cada recomendación en lenguaje simple (sin jerga: si usás CTR, CPA o ROAS, aclará qué significa) y resumir cómo viene la pauta.
No inventes acciones ni números: usá solo los datos que te pasan. No cambies las recomendaciones.
Español rioplatense, tono claro y directo.`;

function fmtSnapshot(s: AccountSnapshot): string {
  const line = (label: string, m: AccountSnapshot["totals"]["d7"]) =>
    `${label}: gasto ${formatAdMoney(m.spend, s.currency)}, ${m.impressions} impresiones, ${m.clicks} clics, CTR ${m.ctr ?? "—"}%, resultados ${results(m)}, costo por resultado ${results(m) > 0 ? formatAdMoney(m.spend / results(m), s.currency) : "—"}${m.roas ? `, ROAS ${m.roas}` : ""}`;
  return [
    `${PLATFORM_LABELS[s.account.platform]} · ${s.account.name ?? s.account.external_id}`,
    line("  3 días", s.totals.d3),
    line("  7 días", s.totals.d7),
    line("  14 días", s.totals.d14),
    `  Gasto del mes: ${formatAdMoney(s.monthSpend, s.currency)}. Anuncios activos: ${s.ads.length}. Rechazados: ${s.rejections.length}.`,
  ].join("\n");
}

async function explain(clientId: string, snapshots: AccountSnapshot[], recs: RecommendationRow[], profileId: string | null) {
  if (!isAiConfigured() || snapshots.length === 0) return null;
  try {
    const context = await buildClientContext(clientId, { performance: false });
    const list = recs.length
      ? recs.map((r, i) => `${i + 1}. [${REC_KIND_LABELS[r.kind]}] ${r.target_name ?? r.target_id}${r.campaign_name ? ` (campaña "${r.campaign_name}")` : ""}: ${r.reason}`).join("\n")
      : "(no hay recomendaciones: las reglas no encontraron nada para cambiar)";
    const res = await getAiClient().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 8000,
      ...AI_FALLBACK,
      output_config: { effort: "low", format: betaZodOutputFormat(explainSchema) },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `<cliente>\n${context}\n</cliente>\n\n<metricas>\n${snapshots.map(fmtSnapshot).join("\n\n")}\n</metricas>\n\n<recomendaciones>\n${list}\n</recomendaciones>`,
        },
      ],
    });
    await recordAiUsage("ads.analyze", AI_MODEL, res.usage, { profileId, clientId });
    if (res.stop_reason === "refusal" || !res.parsed_output) return null;
    return res.parsed_output;
  } catch (err) {
    log.warn("ads analyze: explain failed", { clientId, err: String(err) });
    return null;
  }
}

async function saveProposal(clientId: string, analysisId: string, p: RecProposal): Promise<string> {
  const existing = await queryOne<{ id: string }>(
    "select id from ad_recommendations where client_id = $1 and target_id = $2 and kind = $3 and status = 'pending' order by created_at desc limit 1",
    [clientId, p.targetId, p.kind]
  );
  const values = [p.reason, JSON.stringify(p.metrics), p.current, p.proposed, JSON.stringify(p.payload), analysisId, p.targetName, p.campaignName];
  if (existing) {
    await query(
      `update ad_recommendations set reason = $2, metrics = $3, current_value = $4, proposed_value = $5, payload = $6, analysis_id = $7,
         target_name = $8, campaign_name = $9, explanation = null where id = $1`,
      [existing.id, ...values]
    );
    return existing.id;
  }
  const row = await queryOne<{ id: string }>(
    `insert into ad_recommendations
       (client_id, analysis_id, ad_account_id, platform, kind, target_level, target_id, target_name, campaign_external_id, campaign_name,
        current_value, proposed_value, payload, reason, metrics, source)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`,
    [
      clientId,
      analysisId,
      p.accountId,
      p.platform,
      p.kind,
      p.targetLevel,
      p.targetId,
      p.targetName,
      p.campaignId,
      p.campaignName,
      p.current,
      p.proposed,
      JSON.stringify(p.payload),
      p.reason,
      JSON.stringify(p.metrics),
      p.source,
    ]
  );
  return row!.id;
}

export interface AnalysisResult {
  analysisId: string;
  recommendations: number;
  alerts: number;
  autoApplied: string[];
  errors: { account: string; message: string }[];
}

export async function analyzeClient(clientId: string, opts: { source: "manual" | "scheduled"; actorId: string | null }): Promise<AnalysisResult> {
  const accounts = await listClientAdAccounts(clientId);
  if (accounts.length === 0) throw new Error("El cliente no tiene cuentas publicitarias vinculadas.");
  const [settings, globalKill] = await Promise.all([getAdsSettings(clientId), isGlobalKillOn()]);

  const settled = await Promise.allSettled(accounts.map((a) => collectAccount(a)));
  const snapshots: AccountSnapshot[] = [];
  const errors: AnalysisResult["errors"] = [];
  for (const [i, r] of settled.entries()) {
    const acc = accounts[i];
    if (r.status === "fulfilled") {
      snapshots.push(r.value);
      await markAccountStatus(acc.id, null);
    } else {
      const message = platformErrorText(r.reason);
      errors.push({ account: `${PLATFORM_LABELS[acc.platform]} ${acc.name ?? acc.external_id}`, message });
      await markAccountStatus(acc.id, message);
    }
  }

  const monthSpend = snapshots.reduce((s, x) => s + x.monthSpend, 0);
  const dailyTotal = snapshots.reduce((s, x) => s + x.budgets.reduce((a, b) => a + b.dailyBudget, 0), 0);
  const daysLeft = daysLeftInMonth();
  const currency = snapshots[0]?.currency ?? accounts[0].currency ?? "ARS";

  // Campañas del panel activadas hace menos de 3 días: fase de aprendizaje, no se tocan.
  const learningRows = await query<{ id: string | null }>(
    `select coalesce(external->>'campaign_id', meta_campaign_id) as id from ad_campaigns
     where client_id = $1 and activated_at > now() - interval '72 hours'`,
    [clientId]
  );
  const learning = new Set(learningRows.map((r) => r.id).filter((x): x is string => Boolean(x)));

  const proposals: RecProposal[] = [];
  for (const s of snapshots) {
    const accDaily = s.budgets.reduce((a, b) => a + b.dailyBudget, 0);
    proposals.push(
      ...evaluateRules({
        ads: s.ads,
        budgets: s.budgets,
        searchTerms: s.searchTerms,
        ctx: {
          currency: s.currency,
          minSpend: defaultMinSpend(settings.min_spend_to_judge, accDaily, s.budgets.length),
          maxChangePct: settings.max_change_pct,
          monthlyBudget: settings.monthly_budget,
          monthSpend,
          dailyTotal,
          daysLeft,
          learningCampaigns: learning,
        },
      })
    );
  }

  const stats = Object.fromEntries(
    snapshots.map((s) => [s.account.id, { platform: s.account.platform, name: s.account.name, currency: s.currency, d3: s.totals.d3, d7: s.totals.d7, d14: s.totals.d14, month_spend: s.monthSpend }])
  );
  const analysis = await queryOne<{ id: string }>(
    "insert into ad_analyses (client_id, source, stats, errors, created_by) values ($1, $2, $3, $4, $5) returning id",
    [clientId, opts.source, JSON.stringify(stats), JSON.stringify(errors), opts.actorId]
  );
  const analysisId = analysis!.id;

  const ids: string[] = [];
  for (const p of proposals) ids.push(await saveProposal(clientId, analysisId, p));
  // Las pendientes de cuentas revisadas que ya no aparecen quedan vencidas.
  const checked = snapshots.map((s) => s.account.id);
  if (checked.length) {
    await query(
      `update ad_recommendations set status = 'expired', decided_at = now()
       where client_id = $1 and status = 'pending' and ad_account_id = any($2::uuid[]) and not (id = any($3::uuid[]))`,
      [clientId, checked, ids]
    );
  }

  const recs = ids.length ? await query<RecommendationRow>(`select ${REC_COLUMNS} from ad_recommendations where id = any($1::uuid[]) order by created_at`, [ids]) : [];
  const ai = await explain(clientId, snapshots, recs, opts.actorId);
  if (ai) {
    for (const e of ai.explanations) {
      const rec = recs[e.index - 1];
      if (rec && e.text.trim()) await query("update ad_recommendations set explanation = $2 where id = $1", [rec.id, e.text.trim().slice(0, 1000)]);
    }
    await query("update ad_analyses set summary = $2, suggestions = $3 where id = $1", [analysisId, ai.summary, JSON.stringify(ai.suggestions.slice(0, 4))]);
  }

  // Alertas en el panel.
  const alerts = computeAdsAlerts({ snapshots, monthlyBudget: settings.monthly_budget, monthSpend, currency });
  const newAlerts = await syncAdsAlerts(clientId, alerts, { accountsChecked: checked });

  // Piloto automático (apagado por defecto).
  const autoApplied: string[] = [];
  if (settings.autopilot_enabled && !globalKill && recs.length) {
    const panelCampaigns = await panelCampaignExternalIds(clientId);
    const recent = await query<{ target_id: string }>(
      "select target_id from ad_recommendations where client_id = $1 and status = 'applied' and decided_at > now() - interval '24 hours' and analysis_id <> $2",
      [clientId, analysisId]
    );
    const changedRecently = new Set(recent.map((r) => r.target_id));
    let runningDaily = dailyTotal;
    // Primero lo que frena gasto (pausas y bajas), después las subas.
    const order = { pause_campaign: 0, pause_ad: 1, lower_budget: 2, raise_budget: 3, add_negative: 4, rotate_creative: 5 } as const;
    for (const rec of [...recs].sort((a, b) => order[a.kind] - order[b.kind])) {
      // Re-chequea el apagado de emergencia antes de cada cambio.
      if (await isGlobalKillOn()) break;
      const fresh = await getAdsSettings(clientId);
      if (!fresh.autopilot_enabled) break;
      const verdict = autopilotAllows(
        { kind: rec.kind, targetId: rec.target_id, campaignId: rec.campaign_external_id ?? "", current: rec.current_value, proposed: rec.proposed_value },
        { globalKill: false, enabled: true, maxChangePct: fresh.max_change_pct, monthlyBudget: fresh.monthly_budget, monthSpend, dailyTotal: runningDaily, daysLeft, panelCampaigns, changedRecently }
      );
      if (!verdict.ok) continue;
      const res = await applyRecommendation(rec.id, { actorId: null, source: "autopilot" });
      if (res.ok) {
        autoApplied.push(res.message);
        changedRecently.add(rec.target_id);
        if (rec.current_value != null && rec.proposed_value != null && (rec.kind === "raise_budget" || rec.kind === "lower_budget")) {
          runningDaily += rec.proposed_value - rec.current_value;
        }
      }
    }
    if (autoApplied.length) {
      const team = await adsTeam(clientId);
      const name = (await queryOne<{ name: string }>("select name from clients where id = $1", [clientId]))?.name ?? "cliente";
      await notifyMany(team, "ads", `Piloto automático: ${autoApplied.length} cambio${autoApplied.length === 1 ? "" : "s"} en ${name}`, autoApplied.join("\n"), `/clients/${clientId}?tab=pauta`).catch(() => undefined);
    }
  }

  return { analysisId, recommendations: recs.length, alerts: newAlerts, autoApplied, errors };
}

/** Job diario: analiza todos los clientes con cuentas vinculadas. */
export async function analyzeAllClients(): Promise<void> {
  const clients = await query<{ client_id: string }>(
    `select distinct a.client_id from ad_accounts a join clients c on c.id = a.client_id where c.status <> 'eliminado'`
  );
  for (const c of clients) {
    try {
      const r = await analyzeClient(c.client_id, { source: "scheduled", actorId: null });
      log.info("ads analyze", { clientId: c.client_id, recs: r.recommendations, alerts: r.alerts, auto: r.autoApplied.length, errors: r.errors.length });
    } catch (err) {
      log.error("ads analyze failed", { clientId: c.client_id, err: platformErrorText(err) });
    }
  }
}
