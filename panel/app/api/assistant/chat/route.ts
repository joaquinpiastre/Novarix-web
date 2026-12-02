import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionProfile } from "@/lib/auth/getSessionProfile";
import { can } from "@/lib/auth/permissions";
import { getClientIp } from "@/lib/utils/request";
import { aiErrorMessage, isAiConfigured } from "@/lib/ai/client";
import { runAssistantTurn, TurnInputError, type StreamEvent } from "@/lib/ai/agent";
import { AttachmentError, MAX_ATTACHMENTS_PER_MESSAGE } from "@/lib/ai/attachments";
import { checkAiLimit } from "@/lib/trends/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    conversationId: z.string().uuid().nullable(),
    text: z.string().max(20000),
    attachmentIds: z.array(z.string().uuid()).max(MAX_ATTACHMENTS_PER_MESSAGE).default([]),
    fromMessageIndex: z.number().int().min(0).nullable().optional(),
  })
  .refine((b) => b.text.trim() || b.attachmentIds.length, { message: "Escribí un mensaje o adjuntá un archivo." });

/**
 * Un turno del asistente con la respuesta en vivo: devuelve un stream de
 * eventos JSON, uno por linea (texto, razonamiento, acciones, fin). Si la
 * persona toca "Detener", el navegador corta el pedido y se guarda lo que ya
 * se habia escrito.
 */
export async function POST(req: NextRequest) {
  const { userId, profile } = await getSessionProfile();
  if (!can(profile, "ai.use")) return NextResponse.json({ error: "No tenés acceso al asistente." }, { status: 403 });
  if (!isAiConfigured()) {
    return NextResponse.json({ error: "La IA todavía no está configurada (falta ANTHROPIC_API_KEY en Railway)." }, { status: 503 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  }
  const limit = await checkAiLimit(userId, profile.role);
  if (limit) return NextResponse.json({ error: limit }, { status: 429 });

  const ctx = { userId, profile, ip: getClientIp() };
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: StreamEvent | { type: "error"; message: string }) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
        } catch {
          // El navegador ya cerro la conexion.
        }
      };
      try {
        let wroteData = false;
        await runAssistantTurn(
          ctx,
          parsed.data,
          (e) => {
            if (e.type === "done") wroteData = e.wroteData;
            emit(e);
          },
          req.signal
        );
        // La IA pudo haber cambiado datos de cualquier pantalla.
        if (wroteData) revalidatePath("/", "layout");
      } catch (err) {
        const message = err instanceof TurnInputError || err instanceof AttachmentError ? err.message : aiErrorMessage(err);
        emit({ type: "error", message });
      } finally {
        try {
          controller.close();
        } catch {
          // ya cerrado
        }
      }
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      // no-transform: que la compresion no junte el stream en un solo bloque.
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
