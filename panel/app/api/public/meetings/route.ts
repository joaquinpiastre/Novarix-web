import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { log } from "@/lib/log";
import { notifyMany } from "@/lib/notifications/create";
import { publicCors } from "@/lib/public/cors";
import { getClientIp } from "@/lib/utils/request";
import { MAX_DAYS_AHEAD, MEETING_TIMES, parseSlot, slotKey } from "@/lib/meetings/slots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Agenda de reuniones de la web publica (novarix.agency/agendar).
// GET: horarios ya tomados, para que la web no los ofrezca.
// POST: guarda la reunion (queda en /reuniones) y avisa a los administradores.
// La confirmacion con la persona sigue por WhatsApp.

const METHODS = "GET, POST, OPTIONS";
const MAX_PER_HOUR = 4;

const bodySchema = z.object({
  date: z.string().trim().max(10),
  time: z.enum(MEETING_TIMES),
  mode: z.enum(["meet", "oficina"]),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(40),
  email: z.union([z.literal(""), z.string().trim().email().max(200)]).optional().default(""),
  company: z.string().trim().max(120).optional().default(""),
  topic: z.string().trim().max(1000).optional().default(""),
  // Campo oculto: una persona nunca lo completa.
  website: z.string().max(200).optional().default(""),
});

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function describeSlot(d: Date): string {
  const [date, time] = slotKey(d).split("T");
  const [y, m, day] = date.split("-");
  const weekday = WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
  return `${weekday} ${Number(day)}/${Number(m)}/${y} ${time}`;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: publicCors(req.headers.get("origin"), METHODS) });
}

export async function GET(req: NextRequest) {
  const headers = publicCors(req.headers.get("origin"), METHODS);
  const rows = await query<{ starts_at: string }>(
    `select starts_at from meetings
     where status in ('pendiente', 'confirmada') and starts_at > now() and starts_at < now() + ($1 || ' days')::interval`,
    [String(MAX_DAYS_AHEAD + 1)]
  );
  return NextResponse.json(
    { taken: rows.map((r) => slotKey(new Date(r.starts_at))) },
    { headers: { ...headers, "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const headers = publicCors(req.headers.get("origin"), METHODS);
  if (!headers["Access-Control-Allow-Origin"]) {
    return NextResponse.json({ error: "Origen no permitido." }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Revisá los datos." }, { status: 400, headers });
  }
  const d = parsed.data;
  if (d.website) return NextResponse.json({ ok: true }, { headers });

  const startsAt = parseSlot(d.date, d.time);
  if (!startsAt) {
    return NextResponse.json({ error: "Ese horario no está disponible. Elegí otro." }, { status: 400, headers });
  }

  const ip = getClientIp();
  if (ip) {
    const recent = await queryOne<{ n: number }>(
      "select count(*)::int as n from meetings where ip = $1 and created_at > now() - interval '1 hour'",
      [ip]
    );
    if ((recent?.n ?? 0) >= MAX_PER_HOUR) {
      return NextResponse.json({ error: "Ya pediste varias reuniones. Escribinos por WhatsApp." }, { status: 429, headers });
    }
  }

  let id: string | undefined;
  try {
    const row = await queryOne<{ id: string }>(
      `insert into meetings (name, phone, email, company, topic, starts_at, mode, ip)
       values ($1, $2, nullif($3, ''), nullif($4, ''), nullif($5, ''), $6, $7, $8) returning id`,
      [d.name, d.phone, d.email.toLowerCase(), d.company, d.topic, startsAt.toISOString(), d.mode, ip]
    );
    id = row?.id;
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "Ese horario se acaba de ocupar. Elegí otro." }, { status: 409, headers });
    }
    throw err;
  }

  try {
    const admins = await query<{ id: string }>("select id from profiles where role = 'admin'");
    await notifyMany(
      admins.map((a) => a.id),
      "web_meeting",
      `Nueva reunión: ${d.name} · ${describeSlot(startsAt)}`,
      `${d.mode === "meet" ? "Google Meet" : "En la oficina"}${d.company ? ` · ${d.company}` : ""}${d.topic ? ` · ${d.topic.slice(0, 160)}` : ""}`,
      "/reuniones"
    );
  } catch (err) {
    log.error("meeting notify failed", { err: String(err), id });
  }

  return NextResponse.json({ ok: true }, { headers });
}
