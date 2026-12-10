import { Mail, MessageCircle } from "lucide-react";
import { query } from "@/lib/db";
import { requirePermission } from "@/lib/auth/requirePermission";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { formatDateTime } from "@/lib/utils/dates";
import { LeadStatus } from "./LeadStatus";

export const dynamic = "force-dynamic";

interface Lead {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
  service: string | null;
  budget: string | null;
  message: string;
  status: string;
  created_at: string;
}

const TONE: Record<string, "accent" | "neutral" | "success" | "danger"> = {
  nuevo: "accent",
  contactado: "neutral",
  cliente: "success",
  descartado: "danger",
};

function whatsappLink(phone: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (!digits.startsWith("54")) digits = `549${digits}`;
  return `https://wa.me/${digits}`;
}

export default async function ConsultasPage() {
  await requirePermission("clients.manage");
  const leads = await query<Lead>(
    `select id, name, email, phone, company, service, budget, message, status, created_at
     from web_leads order by (status = 'nuevo') desc, created_at desc limit 200`
  );
  const nuevos = leads.filter((l) => l.status === "nuevo").length;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Consultas web</h1>
        <p className="text-sm text-text-muted">
          Mensajes del formulario de novarix.agency. {nuevos > 0 ? `${nuevos} sin responder.` : "Todo respondido."}
        </p>
      </div>

      {leads.length === 0 ? (
        <Card>
          <p className="text-sm text-text-muted">Todavía no llegaron consultas desde la web.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {leads.map((l) => {
            const wa = l.phone ? whatsappLink(l.phone) : null;
            return (
              <li key={l.id}>
                <Card className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-medium text-text-primary">
                        {l.name}
                        {l.company && <span className="text-sm font-normal text-text-muted">· {l.company}</span>}
                        <Badge tone={TONE[l.status] ?? "neutral"}>{l.status === "nuevo" ? "Nueva" : l.status}</Badge>
                      </p>
                      <p className="text-xs text-text-muted">{formatDateTime(l.created_at)}</p>
                    </div>
                    <LeadStatus id={l.id} status={l.status} />
                  </div>
                  {(l.service || l.budget) && (
                    <p className="text-sm text-text-muted">
                      {l.service && <span>Le interesa: <strong className="text-text-primary">{l.service}</strong></span>}
                      {l.service && l.budget && " · "}
                      {l.budget && <span>Presupuesto: {l.budget}</span>}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap text-sm text-text-primary">{l.message}</p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`mailto:${l.email}?subject=${encodeURIComponent("Tu consulta a Novarix")}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-text-primary hover:border-accent"
                    >
                      <Mail size={14} /> {l.email}
                    </a>
                    {wa && (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-text-primary hover:border-accent"
                      >
                        <MessageCircle size={14} /> {l.phone}
                      </a>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
