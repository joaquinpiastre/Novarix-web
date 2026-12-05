-- Documentos que arma el asistente IA (Word, PDF, Excel, CSV, Markdown) para
-- descargar desde el chat. El archivo vive en el bucket; aca queda de quien es
-- y de que conversacion salio.
create table if not exists public.ai_documents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.ai_conversations(id) on delete set null,
  title text not null,
  format text not null check (format in ('word', 'pdf', 'excel', 'csv', 'markdown')),
  filename text not null,
  mime_type text not null,
  size_bytes bigint not null,
  storage_key text not null,
  created_at timestamptz not null default now()
);
create index if not exists ai_documents_profile_idx on public.ai_documents (profile_id, created_at desc);
create index if not exists ai_documents_conversation_idx on public.ai_documents (conversation_id);
