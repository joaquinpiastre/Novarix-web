import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionProfile } from "@/lib/auth/getSessionProfile";
import { can } from "@/lib/auth/permissions";
import { guessTitle } from "@/lib/docs/markdown";
import { DOC_FORMAT_INFO, DocError, fileNameFor, renderDocument } from "@/lib/docs/render";
import { contentDisposition } from "@/lib/storage/s3";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  text: z.string().min(1).max(400000),
  format: z.enum(["word", "pdf", "excel", "markdown"]),
  title: z.string().max(120).optional(),
});

/**
 * Descargar una respuesta del asistente como archivo (Word, PDF, Excel con
 * sus tablas o Markdown). Se arma en el momento y no se guarda.
 */
export async function POST(req: NextRequest) {
  const { profile } = await getSessionProfile();
  if (!can(profile, "ai.use")) return NextResponse.json({ error: "No tenés acceso al asistente." }, { status: 403 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  const { text, format } = parsed.data;
  // El titulo con el que arranca la respuesta; si no tiene, el de la conversacion.
  const title = guessTitle(text) || parsed.data.title?.trim() || "Respuesta del asistente";

  try {
    const buffer = await renderDocument({ title, format, markdown: text });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "content-type": DOC_FORMAT_INFO[format].mime,
        "content-disposition": contentDisposition("attachment", fileNameFor(title, format)),
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof DocError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
