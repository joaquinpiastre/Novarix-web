import "server-only";
import { toFile } from "@anthropic-ai/sdk";
import type Anthropic from "@anthropic-ai/sdk";
import { query, queryOne } from "@/lib/db";
import { log } from "@/lib/log";
import { buildStorageKey, deleteObject, uploadObject } from "@/lib/storage/s3";
import { getAiClient } from "./client";

// Archivos que se suben al chat del asistente. Cada archivo se guarda en el
// bucket (para verlo/descargarlo desde el panel) y en la Files API de
// Anthropic (la IA lo lee por file_id, sin reenviar el archivo en cada
// mensaje). Word y Excel se convierten a texto antes de mandarlos.

export type AttachmentKind = "image" | "pdf" | "text";

export interface ChatAttachment {
  id: string;
  filename: string;
  mimeType: string;
  kind: AttachmentKind;
  size: number;
}

export const MAX_ATTACHMENTS_PER_MESSAGE = 10;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // limite de la API por imagen
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TEXT_CHARS = 1_000_000; // ~250k tokens: mas que eso no entra bien en una conversacion

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const TEXT_EXTENSIONS: Record<string, string> = {
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  json: "application/json",
  html: "text/html",
  htm: "text/html",
  xml: "application/xml",
};

const EXTENSION_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  docx: DOCX,
  xlsx: XLSX,
  ...TEXT_EXTENSIONS,
};

/** Lo que acepta el selector de archivos del navegador. */
export const ACCEPTED_EXTENSIONS = Object.keys(EXTENSION_TYPES).map((e) => `.${e}`).join(",");

export class AttachmentError extends Error {}

function extensionOf(filename: string): string {
  return filename.toLowerCase().split(".").pop() ?? "";
}

/** El tipo que manda el navegador no es confiable (a veces viene vacio): se decide por la extension. */
export function resolveType(filename: string, browserType: string): string | null {
  const byExt = EXTENSION_TYPES[extensionOf(filename)];
  if (byExt) return byExt;
  if (IMAGE_TYPES.has(browserType) || browserType === "application/pdf") return browserType;
  return null;
}

async function docxToText(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const res = await mammoth.extractRawText({ buffer });
  return res.value;
}

async function xlsxToText(buffer: Buffer): Promise<string> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const parts: string[] = [];
  workbook.eachSheet((sheet) => {
    const rows: string[] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const values: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell) => {
        const text = (cell.text ?? "").replace(/\r?\n/g, " ").trim();
        values.push(/[",;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);
      });
      rows.push(values.join(","));
    });
    parts.push(`## Hoja: ${sheet.name}\n${rows.join("\n")}`);
  });
  return parts.join("\n\n");
}

interface Prepared {
  kind: AttachmentKind;
  /** Lo que se manda a la IA (para Word/Excel, el texto extraido). */
  forModel: { data: Buffer; filename: string; type: string };
}

async function prepare(buffer: Buffer, filename: string, type: string): Promise<Prepared> {
  if (IMAGE_TYPES.has(type)) {
    if (buffer.length > MAX_IMAGE_BYTES) throw new AttachmentError(`La imagen "${filename}" pesa más de 5 MB.`);
    return { kind: "image", forModel: { data: buffer, filename, type } };
  }
  if (type === "application/pdf") return { kind: "pdf", forModel: { data: buffer, filename, type } };

  let text: string;
  try {
    if (type === DOCX) text = await docxToText(buffer);
    else if (type === XLSX) text = await xlsxToText(buffer);
    else text = buffer.toString("utf8");
  } catch (err) {
    log.warn("assistant attachment conversion failed", { filename, err: String(err) });
    throw new AttachmentError(`No se pudo leer "${filename}". ¿Está dañado o protegido con contraseña?`);
  }
  if (!text.trim()) throw new AttachmentError(`"${filename}" no tiene texto para leer.`);
  if (text.length > MAX_TEXT_CHARS) {
    throw new AttachmentError(`"${filename}" es demasiado largo para el chat. Partilo en archivos más chicos o subí solo la parte que necesitás.`);
  }
  const converted = type === DOCX || type === XLSX;
  return {
    kind: "text",
    forModel: {
      data: Buffer.from(text, "utf8"),
      filename: converted ? `${filename}.txt` : filename,
      type: "text/plain",
    },
  };
}

/** Valida, guarda en el bucket y sube a la Files API. Queda sin conversacion hasta que se manda el mensaje. */
export async function saveAttachment(profileId: string, file: File): Promise<ChatAttachment> {
  const type = resolveType(file.name, file.type);
  if (!type) {
    throw new AttachmentError(`No se puede leer "${file.name}". Subí imágenes, PDF, Word, Excel o archivos de texto (CSV, TXT, JSON).`);
  }
  if (file.size === 0) throw new AttachmentError(`"${file.name}" está vacío.`);
  if (file.size > MAX_FILE_BYTES) throw new AttachmentError(`"${file.name}" pesa más de 25 MB.`);

  const buffer = Buffer.from(await file.arrayBuffer());
  const prepared = await prepare(buffer, file.name, type);

  const storageKey = buildStorageKey(`assistant/${profileId}`, file.name);
  await uploadObject(storageKey, buffer, type);

  let fileId: string;
  try {
    const uploaded = await getAiClient().files.upload({
      file: await toFile(prepared.forModel.data, prepared.forModel.filename, { type: prepared.forModel.type }),
    });
    fileId = uploaded.id;
  } catch (err) {
    await deleteObject(storageKey).catch(() => undefined);
    throw err;
  }

  const row = await queryOne<{ id: string }>(
    `insert into ai_attachments (profile_id, filename, mime_type, size_bytes, kind, storage_key, anthropic_file_id)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [profileId, file.name, type, file.size, prepared.kind, storageKey, fileId]
  );
  return { id: row!.id, filename: file.name, mimeType: type, kind: prepared.kind, size: file.size };
}

interface AttachmentRow {
  id: string;
  filename: string;
  mime_type: string;
  kind: AttachmentKind;
  size_bytes: number;
  storage_key: string;
  anthropic_file_id: string;
  conversation_id: string | null;
}

function toChat(r: AttachmentRow): ChatAttachment {
  return { id: r.id, filename: r.filename, mimeType: r.mime_type, kind: r.kind, size: Number(r.size_bytes) };
}

/**
 * Adjuntos que la persona puede mandar en este mensaje: los suyos, todavia
 * sin conversacion o ya de esta misma (al editar o regenerar un mensaje).
 */
export async function claimAttachments(profileId: string, conversationId: string, ids: string[]): Promise<AttachmentRow[]> {
  if (!ids.length) return [];
  const rows = await query<AttachmentRow>(
    `select id, filename, mime_type, kind, size_bytes::float8 as size_bytes, storage_key, anthropic_file_id, conversation_id
     from ai_attachments
     where profile_id = $1 and id = any($2::uuid[]) and (conversation_id is null or conversation_id = $3)`,
    [profileId, ids, conversationId]
  );
  if (rows.length !== new Set(ids).size) throw new AttachmentError("Algún archivo ya no está disponible. Volvé a subirlo.");
  await query("update ai_attachments set conversation_id = $1 where id = any($2::uuid[])", [conversationId, ids]);
  // Mismo orden en que los eligio la persona.
  return ids.map((id) => rows.find((r) => r.id === id)!).filter(Boolean);
}

/** Bloques para la API: imagen o documento leido por file_id. */
export function attachmentBlocks(rows: AttachmentRow[]): Anthropic.Beta.BetaContentBlockParam[] {
  return rows.map((r) =>
    r.kind === "image"
      ? { type: "image", source: { type: "file", file_id: r.anthropic_file_id } }
      : { type: "document", source: { type: "file", file_id: r.anthropic_file_id }, title: r.filename }
  );
}

/** Para mostrar los adjuntos en el historial: file_id -> adjunto. */
export async function attachmentsForConversation(profileId: string, conversationId: string): Promise<Map<string, ChatAttachment>> {
  const rows = await query<AttachmentRow>(
    `select id, filename, mime_type, kind, size_bytes::float8 as size_bytes, storage_key, anthropic_file_id, conversation_id
     from ai_attachments where profile_id = $1 and conversation_id = $2`,
    [profileId, conversationId]
  );
  return new Map(rows.map((r) => [r.anthropic_file_id, toChat(r)]));
}

export async function getAttachmentForDownload(
  profileId: string,
  id: string
): Promise<{ storage_key: string; filename: string; mime_type: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return queryOne("select storage_key, filename, mime_type from ai_attachments where id = $1 and profile_id = $2", [id, profileId]);
}

/** Borra los archivos (bucket + Anthropic). Lo que falle se registra y no corta el borrado. */
async function purge(rows: { id: string; storage_key: string; anthropic_file_id: string }[]): Promise<void> {
  for (const r of rows) {
    await deleteObject(r.storage_key).catch((err) => log.warn("assistant attachment s3 delete failed", { id: r.id, err: String(err) }));
    await getAiClient()
      .files.delete(r.anthropic_file_id)
      .catch((err: unknown) => log.warn("assistant attachment anthropic delete failed", { id: r.id, err: String(err) }));
  }
  if (rows.length) await query("delete from ai_attachments where id = any($1::uuid[])", [rows.map((r) => r.id)]);
}

export async function deleteConversationAttachments(profileId: string, conversationId: string): Promise<void> {
  const rows = await query<{ id: string; storage_key: string; anthropic_file_id: string }>(
    "select id, storage_key, anthropic_file_id from ai_attachments where profile_id = $1 and conversation_id = $2",
    [profileId, conversationId]
  );
  await purge(rows);
}

/** Un adjunto que se subio y se saco antes de mandar el mensaje. */
export async function discardAttachment(profileId: string, id: string): Promise<void> {
  const rows = await query<{ id: string; storage_key: string; anthropic_file_id: string }>(
    "select id, storage_key, anthropic_file_id from ai_attachments where id = $1 and profile_id = $2 and conversation_id is null",
    [id, profileId]
  );
  await purge(rows);
}

/** Archivos subidos que nunca se mandaron (se cerro la pestaña, etc.): se borran al dia siguiente. */
export async function cleanupUnsentAttachments(): Promise<number> {
  const rows = await query<{ id: string; storage_key: string; anthropic_file_id: string }>(
    "select id, storage_key, anthropic_file_id from ai_attachments where conversation_id is null and created_at < now() - interval '1 day' limit 200"
  );
  await purge(rows);
  return rows.length;
}
