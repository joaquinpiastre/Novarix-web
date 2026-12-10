-- Consultas que llegan desde el formulario de contacto de novarix.agency.
-- La web es estatica (Hostinger), asi que manda los datos al endpoint
-- publico del panel (/api/public/contact). Aca quedan para responderlas.
create table if not exists public.web_leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  company text,
  service text,
  budget text,
  message text not null,
  page text,
  ip text,
  status text not null default 'nuevo' check (status in ('nuevo', 'contactado', 'cliente', 'descartado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists web_leads_created_idx on public.web_leads (created_at desc);
create index if not exists web_leads_ip_idx on public.web_leads (ip, created_at desc);
