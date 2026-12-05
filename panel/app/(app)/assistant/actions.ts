"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requirePermission } from "@/lib/auth/requirePermission";
import { attachmentsForConversation, deleteConversationAttachments } from "@/lib/ai/attachments";
import { loadConversation, toChatEntries, type ChatEntry } from "@/lib/ai/agent";
import { deleteConversationDocuments } from "@/lib/docs/store";

export interface ConversationListItem {
  id: string;
  title: string;
  pinned: boolean;
  updated_at: string;
}

const idSchema = z.string().uuid();

export async function deleteConversation(id: string): Promise<void> {
  const { userId } = await requirePermission("ai.use");
  if (!idSchema.safeParse(id).success) return;
  await deleteConversationAttachments(userId, id);
  await deleteConversationDocuments(userId, id);
  await query("delete from ai_conversations where id = $1 and profile_id = $2", [id, userId]);
  revalidatePath("/assistant");
}

export async function renameConversation(id: string, title: string): Promise<{ error?: string }> {
  const { userId } = await requirePermission("ai.use");
  const clean = title.trim().slice(0, 80);
  if (!idSchema.safeParse(id).success || !clean) return { error: "Escribí un nombre." };
  await query("update ai_conversations set title = $3, title_generated = true where id = $1 and profile_id = $2", [id, userId, clean]);
  revalidatePath("/assistant");
  return {};
}

export async function setConversationPinned(id: string, pinned: boolean): Promise<void> {
  const { userId } = await requirePermission("ai.use");
  if (!idSchema.safeParse(id).success) return;
  await query("update ai_conversations set pinned = $3 where id = $1 and profile_id = $2", [id, userId, pinned]);
  revalidatePath("/assistant");
}

/** Busca en el titulo y en lo que se habló (texto de los mensajes). */
export async function searchConversations(term: string): Promise<ConversationListItem[]> {
  const { userId } = await requirePermission("ai.use");
  const q = term.trim().slice(0, 100);
  if (!q) return [];
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return query<ConversationListItem>(
    `select id, title, pinned, updated_at from ai_conversations
     where profile_id = $1
       and (title ilike $2 or exists (
         select 1 from jsonb_array_elements(messages) m,
              jsonb_array_elements(case when jsonb_typeof(m->'content') = 'array' then m->'content' else '[]'::jsonb end) b
         where b->>'type' = 'text' and b->>'text' ilike $2 and b->>'text' not like '<contexto>%'))
     order by updated_at desc limit 30`,
    [userId, like]
  );
}

/** Historial ya guardado (despues de cortar una respuesta, para poder editar o regenerar). */
export async function getConversationEntries(id: string): Promise<ChatEntry[] | null> {
  const { userId } = await requirePermission("ai.use");
  if (!idSchema.safeParse(id).success) return null;
  const conversation = await loadConversation(userId, id);
  if (!conversation) return null;
  return toChatEntries(conversation.messages, await attachmentsForConversation(userId, id));
}
