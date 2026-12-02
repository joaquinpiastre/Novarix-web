import { NextResponse, type NextRequest } from "next/server";
import { getSessionProfile } from "@/lib/auth/getSessionProfile";
import { can } from "@/lib/auth/permissions";
import { aiErrorMessage, isAiConfigured } from "@/lib/ai/client";
import { AttachmentError, discardAttachment, saveAttachment } from "@/lib/ai/attachments";
import { log } from "@/lib/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Sube un archivo para adjuntarlo al proximo mensaje del asistente. */
export async function POST(req: NextRequest) {
  const { userId, profile } = await getSessionProfile();
  if (!can(profile, "ai.use")) return NextResponse.json({ error: "No tenés acceso al asistente." }, { status: 403 });
  if (!isAiConfigured()) return NextResponse.json({ error: "La IA todavía no está configurada." }, { status: 503 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No llegó ningún archivo." }, { status: 400 });

  try {
    const attachment = await saveAttachment(userId, file);
    return NextResponse.json({ attachment });
  } catch (err) {
    if (err instanceof AttachmentError) return NextResponse.json({ error: err.message }, { status: 400 });
    log.error("assistant upload failed", { err: String(err) });
    const message = err instanceof Error && err.message.startsWith("Falta") ? "El almacenamiento de archivos no está configurado." : aiErrorMessage(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Saca un archivo que se subio pero no se llego a mandar. */
export async function DELETE(req: NextRequest) {
  const { userId, profile } = await getSessionProfile();
  if (!can(profile, "ai.use")) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Archivo inválido." }, { status: 400 });
  await discardAttachment(userId, id);
  return NextResponse.json({ ok: true });
}
