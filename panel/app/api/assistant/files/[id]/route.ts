import { NextResponse, type NextRequest } from "next/server";
import { getSessionProfile } from "@/lib/auth/getSessionProfile";
import { getAttachmentForDownload } from "@/lib/ai/attachments";
import { getSignedDownloadUrl, getSignedInlineUrl } from "@/lib/storage/s3";

export const dynamic = "force-dynamic";

/** Ver (imagenes) o descargar un archivo adjuntado al asistente. Solo quien lo subio. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const { userId } = await getSessionProfile();
  const file = await getAttachmentForDownload(userId, params.id);
  if (!file) return NextResponse.json({ error: "No encontrado." }, { status: 404 });

  const inline = req.nextUrl.searchParams.get("inline") === "1";
  const url = inline
    ? await getSignedInlineUrl(file.storage_key, file.filename, file.mime_type, 3600)
    : await getSignedDownloadUrl(file.storage_key, file.filename);
  return NextResponse.redirect(url);
}
