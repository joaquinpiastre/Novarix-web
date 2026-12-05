import { NextResponse, type NextRequest } from "next/server";
import { getSessionProfile } from "@/lib/auth/getSessionProfile";
import { getDocumentForDownload } from "@/lib/docs/store";
import { getSignedDownloadUrl, getSignedInlineUrl } from "@/lib/storage/s3";

export const dynamic = "force-dynamic";

/** Descargar (o ver, con ?inline=1) un documento que armó la IA. Solo quien lo pidió. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const { userId } = await getSessionProfile();
  const doc = await getDocumentForDownload(userId, params.id);
  if (!doc) return NextResponse.json({ error: "El documento no existe o ya se borró." }, { status: 404 });

  const inline = req.nextUrl.searchParams.get("inline") === "1";
  const url = inline
    ? await getSignedInlineUrl(doc.storage_key, doc.filename, doc.mime_type, 600)
    : await getSignedDownloadUrl(doc.storage_key, doc.filename);
  return NextResponse.redirect(url);
}
