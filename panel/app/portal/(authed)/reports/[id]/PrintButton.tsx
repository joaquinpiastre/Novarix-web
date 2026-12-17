import { Download } from "lucide-react";

/** Descarga el reporte en PDF (generado en el servidor). */
export function PrintButton({ reportId }: { reportId: string }) {
  return (
    <a
      href={`/api/files/metrics-reports/${reportId}/pdf`}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-text-primary hover:bg-surface-hover"
    >
      <Download className="h-4 w-4" /> Descargar PDF
    </a>
  );
}
