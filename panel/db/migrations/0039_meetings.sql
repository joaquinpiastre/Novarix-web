-- Reuniones que se agendan desde novarix.agency/agendar. La persona elige dia
-- y horario en la web, queda guardado aca y confirma por WhatsApp.
create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  email text,
  company text,
  topic text,
  starts_at timestamptz not null,
  mode text not null default 'meet' check (mode in ('meet', 'oficina')),
  status text not null default 'pendiente' check (status in ('pendiente', 'confirmada', 'realizada', 'cancelada')),
  notes text,
  ip text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Un mismo horario no se puede tomar dos veces (salvo que se cancele).
create unique index if not exists meetings_slot_taken_uniq on public.meetings (starts_at) where status in ('pendiente', 'confirmada');
create index if not exists meetings_starts_idx on public.meetings (starts_at);
create index if not exists meetings_ip_idx on public.meetings (ip, created_at desc);
