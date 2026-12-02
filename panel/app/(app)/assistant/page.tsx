import { requirePermission } from "@/lib/auth/requirePermission";
import { can } from "@/lib/auth/permissions";
import { query } from "@/lib/db";
import { isAiConfigured } from "@/lib/ai/client";
import { loadConversation, toChatEntries } from "@/lib/ai/agent";
import { ACCEPTED_EXTENSIONS, attachmentsForConversation } from "@/lib/ai/attachments";
import { AssistantChat } from "./AssistantChat";
import type { ConversationListItem } from "./actions";

export const dynamic = "force-dynamic";

export default async function AssistantPage({ searchParams }: { searchParams: { c?: string } }) {
  const { userId, profile } = await requirePermission("ai.use");

  const conversations = await query<ConversationListItem>(
    "select id, title, pinned, updated_at from ai_conversations where profile_id = $1 order by pinned desc, updated_at desc limit 100",
    [userId]
  );
  const current =
    searchParams.c && /^[0-9a-f-]{36}$/i.test(searchParams.c) ? await loadConversation(userId, searchParams.c) : null;
  const entries = current ? toChatEntries(current.messages, await attachmentsForConversation(userId, current.id)) : [];

  const suggestions = [
    "¿Qué se graba esta semana y quién está a cargo?",
    "Armá 4 reels para la semana que viene para un cliente, con guion y copy",
    "Resumime cómo viene un cliente: contenido, tickets y métricas de Meta",
    "¿Qué tickets están abiertos y cuáles están por vencer?",
    "Buscá qué está haciendo la competencia de un cliente en redes",
    ...(can(profile, "payments_in.manage") ? ["¿Cuánto cobramos este mes y qué falta cobrar?"] : []),
  ];

  return (
    <AssistantChat
      key={current?.id ?? "new"}
      configured={isAiConfigured()}
      firstName={profile.full_name.split(" ")[0] ?? ""}
      conversations={conversations}
      conversationId={current?.id ?? null}
      initialEntries={entries}
      suggestions={suggestions}
      accept={ACCEPTED_EXTENSIONS}
    />
  );
}
