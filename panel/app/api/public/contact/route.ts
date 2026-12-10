import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { log } from "@/lib/log";
import { notifyMany } from "@/lib/notifications/create";
import { getClientIp } from "@/lib/utils/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Formulario de contacto de la web publica (novarix.agency, sitio estatico).
// Sin sesion: se valida el origen, hay un campo trampa para bots y un limite
// por IP. Cada consulta queda en /consultas y avisa a los administradores.

const ALLOWED_ORIGINS = new Set([
  "https://novarix.agency",
  "https://www.novarix.agency",
  ...(process.env.PUBLIC_SITE_EXTRA_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean),
]);
const MAX_PER_HOUR = 5;

const bodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(40).optional().default(""),
  company: z.string().trim().max(120).optional().default(""),
  service: z.string().trim().max(80).optional().default(""),
  budget: z.string().trim().max(80).optional().default(""),
  message: z.string().trim().min(5).max(5000),
  page: z.string().trim().max(200).optional().default(""),
  // Campo oculto: una persona nunca lo completa.
  website: z.string().max(200).optional().default(""),
});

function cors(origin: string | null): Record<string, string> {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req.headers.get("origin")) });
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const headers = cors(origin);
  if (!headers["Access-Control-Allow-Origin"]) {
    return NextResponse.json({ error: "Origen no permitido." }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Revisá los datos del formulario." }, { status: 400, headers });
  }
  const d = parsed.data;
  // Bot: se responde "ok" para no darle pistas, pero no se guarda nada.
  if (d.website) return NextResponse.json({ ok: true }, { headers });

  const ip = getClientIp();
  if (ip) {
    const recent = await queryOne<{ n: number }>(
      "select count(*)::int as n from web_leads where ip = $1 and created_at > now() - interval '1 hour'",
      [ip]
    );
    if ((recent?.n ?? 0) >= MAX_PER_HOUR) {
      return NextResponse.json({ error: "Recibimos varios mensajes seguidos. Escribinos por WhatsApp." }, { status: 429, headers });
    }
  }

  const row = await queryOne<{ id: string }>(
    `insert into web_leads (name, email, phone, company, service, budget, message, page, ip)
     values ($1, $2, nullif($3, ''), nullif($4, ''), nullif($5, ''), nullif($6, ''), $7, nullif($8, ''), $9) returning id`,
    [d.name, d.email.toLowerCase(), d.phone, d.company, d.service, d.budget, d.message, d.page, ip]
  );

  try {
    const admins = await query<{ id: string }>("select id from profiles where role = 'admin'");
    await notifyMany(
      admins.map((a) => a.id),
      "web_lead",
      `Nueva consulta de la web: ${d.name}`,
      `${d.service ? `${d.service} · ` : ""}${d.message.slice(0, 180)}`,
      "/consultas"
    );
  } catch (err) {
    log.error("web lead notify failed", { err: String(err), id: row?.id });
  }

  return NextResponse.json({ ok: true }, { headers });
}
