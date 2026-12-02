-- Asistente IA tipo chat de Claude: archivos adjuntos, conversaciones
-- fijadas y titulo generado por la IA.

alter table public.ai_conversations
  add column if not exists pinned boolean not null default false,
  add column if not exists title_generated boolean not null default false;

-- Archivos que la persona sube al chat. Se guardan dos copias: en el bucket
-- (para verlos y descargarlos desde el panel) y en la Files API de Anthropic
-- (para que la IA los lea sin reenviarlos en cada mensaje). conversation_id
-- queda en null hasta que se manda el mensaje.
create table if not exists public.ai_attachments (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.ai_conversations(id) on delete set null,
  filename text not null,
  mime_type text not null,
  size_bytes bigint not null,
  -- image | pdf | text (text incluye Word/Excel convertidos a texto)
  kind text not null check (kind in ('image', 'pdf', 'text')),
  storage_key text not null,
  anthropic_file_id text not null,
  created_at timestamptz not null default now()
);
create index if not exists ai_attachments_profile_idx on public.ai_attachments (profile_id, created_at desc);
create index if not exists ai_attachments_conversation_idx on public.ai_attachments (conversation_id);
create index if not exists ai_attachments_file_idx on public.ai_attachments (anthropic_file_id);
