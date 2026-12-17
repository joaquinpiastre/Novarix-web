import { NextResponse, type NextRequest } from "next/server";
import { getSessionProfile } from "@/lib/auth/getSessionProfile";
import { requireClient } from "@/lib/auth/requireClient";
import { requireClientAccess } from "@/lib/auth/requireClientAccess";
import { queryOne } from "@/lib/db";
import { getMetricsReport } from "@/lib/meta/report";
import { renderReportPdf } from "@/lib/meta/reportPdf";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// PDF de un reporte de métricas. El equipo descarga los de sus clientes; un
// cliente solo los suyos y solo si están compartidos.
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!UUID.test(params.id)) return NextResponse.json({ error: "No encontrado." }, { status: 404 });
  const { profile } = await getSessionProfile();
  const owner = await queryOne<{ client_id: string }>("select client_id from metrics_reports where id = $1", [params.id]);
  if (!owner) return NextResponse.json({ error: "No encontrado." }, { status: 404 });

  if (profile.role === "client") {
    const access = await requireClient();
    if (access.clientId !== owner.client_id) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  } else {
    await requireClientAccess(owner.client_id);
  }

  const report = await getMetricsReport(owner.client_id, params.id);
  if (!report) return NextResponse.json({ error: "No encontrado." }, { status: 404 });
  if (profile.role === "client" && !report.shared_with_client) return NextResponse.json({ error: "No encontrado." }, { status: 404 });
  const client = await queryOne<{ name: string }>("select name from clients where id = $1", [owner.client_id]);

  const { body, filename } = await renderReportPdf(report.report, {
    title: report.title,
    clientName: client?.name ?? "Cliente",
    from: report.period_from,
    to: report.period_to,
  });
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "cache-control": "private, no-store",
    },
  });
}
