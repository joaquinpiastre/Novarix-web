import "server-only";
import { query, queryOne } from "@/lib/db";
import { log } from "@/lib/log";
import { buildStorageKey, deleteObject, uploadObject } from "@/lib/storage/s3";
import type { Sheet } from "./markdown";
import { DOC_FORMAT_INFO, fileNameFor, renderDocument, type DocFormat } from "./render";

// Documentos que arma la IA: se generan, se guardan en el bucket y se
// descargan desde el chat (solo la persona dueña de la conversación).

export interface GeneratedDoc {
  id: string;
  title: string;
  format: DocFormat;
  filename: string;
  size: number;
}

export function documentUrl(id: string): string {
  return `/api/assistant/documents/${id}`;
}

export async function saveGeneratedDocument(
  profileId: string,
  conversationId: string | null,
  input: { title: string; format: DocFormat; markdown?: string; sheets?: Sheet[] }
): Promise<GeneratedDoc> {
  const buffer = await renderDocument(input);
  const info = DOC_FORMAT_INFO[input.format];
  const filename = fileNameFor(input.title, input.format);
  const storageKey = buildStorageKey(`assistant/${profileId}/docs`, filename);
  await uploadObject(storageKey, buffer, info.mime);
  const row = await queryOne<{ id: string }>(
    `insert into ai_documents (profile_id, conversation_id, title, format, filename, mime_type, size_bytes, storage_key)
     values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
    [profileId, conversationId, input.title, input.format, filename, info.mime, buffer.length, storageKey]
  );
  return { id: row!.id, title: input.title, format: input.format, filename, size: buffer.length };
}

export async function getDocumentForDownload(
  profileId: string,
  id: string
): Promise<{ storage_key: string; filename: string; mime_type: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return queryOne("select storage_key, filename, mime_type from ai_documents where id = $1 and profile_id = $2", [id, profileId]);
}

/** Al borrar una conversación se borran también sus documentos (bucket + tabla). */
export async function deleteConversationDocuments(profileId: string, conversationId: string): Promise<void> {
  const rows = await query<{ id: string; storage_key: string }>(
    "select id, storage_key from ai_documents where profile_id = $1 and conversation_id = $2",
    [profileId, conversationId]
  );
  for (const r of rows) {
    await deleteObject(r.storage_key).catch((err) => log.warn("ai document s3 delete failed", { id: r.id, err: String(err) }));
  }
  if (rows.length) await query("delete from ai_documents where id = any($1::uuid[])", [rows.map((r) => r.id)]);
}
