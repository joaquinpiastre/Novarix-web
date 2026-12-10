import { CalendarClock, Mail, MapPin, MessageCircle, Video } from "lucide-react";
import { query } from "@/lib/db";
import { requirePermission } from "@/lib/auth/requirePermission";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { mendozaDateKey, mendozaTime } from "@/lib/utils/dates";
import { MeetingStatus } from "./MeetingStatus";

export const dynamic = "force-dynamic";

interface Meeting {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  company: string | null;
  topic: string | null;
  starts_at: string;
  mode: "meet" | "oficina";
  status: string;
  created_at: string;
}

const TONE: Record<string, "accent" | "neutral" | "success" | "danger" | "warning"> = {
  pendiente: "warning",
  confirmada: "accent",
  realizada: "success",
  cancelada: "danger",
};

const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function dayLabel(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  return `${WEEKDAYS[wd]} ${d} de ${MONTHS[m - 1]}`;
}

function whatsappLink(phone: string, text: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (!digits.startsWith("54")) digits = `549${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function MeetingCard({ m }: { m: Meeting }) {
  const day = dayLabel(mendozaDateKey(m.starts_at));
  const time = mendozaTime(m.starts_at);
  const wa = whatsappLink(
    m.phone,
    `Hola ${m.name.split(" ")[0]}, te escribo de Novarix para confirmar la reunión del ${day.toLowerCase()} a las ${time}${
      m.mode === "meet" ? " por Google Meet. Te paso el link:" : " en nuestra oficina de Alsina 2095, San Rafael."
    }`
  );
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex w-16 shrink-0 flex-col items-center rounded-lg bg-accent/15 py-1.5 text-accent">
            <span className="text-lg font-semibold leading-none">{time}</span>
            <span className="mt-1 text-[10px] uppercase">{m.mode === "meet" ? "Meet" : "Oficina"}</span>
          </div>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-medium text-text-primary">
              {m.name}
              {m.company && <span className="text-sm font-normal text-text-muted">· {m.company}</span>}
              <Badge tone={TONE[m.status] ?? "neutral"}>{m.status}</Badge>
            </p>
            <p className="flex items-center gap-1.5 text-xs text-text-muted">
              {m.mode === "meet" ? <Video size={12} /> : <MapPin size={12} />}
              {day} · {m.mode === "meet" ? "Google Meet" : "En la oficina"}
            </p>
          </div>
        </div>
        <MeetingStatus id={m.id} status={m.status} />
      </div>
      {m.topic && <p className="whitespace-pre-wrap text-sm text-text-primary">{m.topic}</p>}
      <div className="flex flex-wrap gap-2">
        {wa && (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-success/15 px-3 py-1.5 text-sm font-medium text-success hover:bg-success/25"
          >
            <MessageCircle size={14} /> Confirmar por WhatsApp · {m.phone}
          </a>
        )}
        {m.email && (
          <a
            href={`mailto:${m.email}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-text-primary hover:border-accent"
          >
            <Mail size={14} /> {m.email}
          </a>
        )}
      </div>
    </Card>
  );
}

export default async function ReunionesPage() {
  await requirePermission("clients.manage");
  const [upcoming, past] = await Promise.all([
    query<Meeting>(
      `select id, name, phone, email, company, topic, starts_at, mode, status, created_at
       from meetings where starts_at >= now() - interval '2 hours' order by starts_at limit 200`
    ),
    query<Meeting>(
      `select id, name, phone, email, company, topic, starts_at, mode, status, created_at
       from meetings where starts_at < now() - interval '2 hours' order by starts_at desc limit 30`
    ),
  ]);
  const pending = upcoming.filter((m) => m.status === "pendiente").length;

  const groups = new Map<string, Meeting[]>();
  for (const m of upcoming) {
    const key = mendozaDateKey(m.starts_at);
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Reuniones</h1>
        <p className="text-sm text-text-muted">
          Las que se agendan desde novarix.agency/agendar.{" "}
          {pending > 0 ? `${pending} por confirmar.` : "Todas confirmadas."}
        </p>
      </div>

      {upcoming.length === 0 ? (
        <Card className="flex items-center gap-3">
          <CalendarClock size={20} className="text-text-muted" />
          <p className="text-sm text-text-muted">No hay reuniones próximas.</p>
        </Card>
      ) : (
        [...groups.entries()].map(([key, list]) => (
          <section key={key} className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-text-muted">{dayLabel(key)}</h2>
            {list.map((m) => (
              <MeetingCard key={m.id} m={m} />
            ))}
          </section>
        ))
      )}

      {past.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-sm font-semibold text-text-muted">Anteriores ({past.length})</summary>
          <div className="mt-3 flex flex-col gap-3">
            {past.map((m) => (
              <MeetingCard key={m.id} m={m} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
