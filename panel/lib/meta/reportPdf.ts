import "server-only";
import { renderDocument, fileNameFor } from "@/lib/docs/render";
import { periodText } from "./periods";
import { AREA_LABELS, HEALTH_LABELS, type MetricsReport } from "./reportSchema";

// PDF del reporte de métricas (el mismo contenido que la pantalla), armado
// con el generador de documentos del panel (pdf-lib).

const TREND: Record<MetricsReport["highlights"][number]["trend"], string> = {
  sube: "Sube",
  baja: "Baja",
  estable: "Estable",
  sin_dato: "Sin dato",
};

const PRIORITY: Record<MetricsReport["recommendations"][number]["priority"], string> = { alta: "Alta", media: "Media", baja: "Baja" };

/** Escapa lo que Markdown interpretaría (el texto viene de la IA). */
function md(s: string): string {
  return s.replace(/([\\`*_[\]|#<>])/g, "\\$1").replace(/\r?\n/g, " ").trim();
}

export function reportMarkdown(r: MetricsReport, opts: { clientName: string; from: string; to: string }): string {
  const out: string[] = [];
  out.push(`**${md(opts.clientName)}** · ${periodText(opts.from, opts.to)} · Estado general: **${HEALTH_LABELS[r.health]}**`);
  out.push("");
  out.push("## Resumen");
  out.push(md(r.summary));
  if (r.highlights.length) {
    out.push("", "## Números clave", "", "| Indicador | Valor | Tendencia | Comentario |", "| --- | --- | --- | --- |");
    for (const h of r.highlights) out.push(`| ${md(h.label)} | ${md(h.value)} | ${TREND[h.trend]} | ${md(h.comment)} |`);
  }
  for (const c of r.channels) out.push("", `## ${md(c.channel)}`, md(c.analysis));
  if (r.wins.length) out.push("", "## Lo que funcionó", ...r.wins.map((w) => `- ${md(w)}`));
  if (r.problems.length) out.push("", "## Lo que hay que mejorar", ...r.problems.map((p) => `- ${md(p)}`));
  if (r.recommendations.length) {
    out.push("", "## Próximos pasos");
    r.recommendations.forEach((x, i) => {
      out.push("", `### ${i + 1}. ${md(x.title)}`, `*${AREA_LABELS[x.area]} · Prioridad ${PRIORITY[x.priority]}*`, "", md(x.detail));
      if (x.metric_to_watch) out.push("", `Qué mirar: ${md(x.metric_to_watch)}`);
    });
  }
  out.push("", "---", "Reporte preparado por Novarix.");
  return out.join("\n");
}

export async function renderReportPdf(r: MetricsReport, opts: { title: string; clientName: string; from: string; to: string }): Promise<{ body: Buffer; filename: string }> {
  const body = await renderDocument({ title: opts.title, format: "pdf", markdown: reportMarkdown(r, opts) });
  return { body, filename: fileNameFor(`${opts.clientName} - ${opts.title}`, "pdf") };
}
