-- Campañas de Meta Ads armadas y manejadas por la IA.
-- Flujo: la IA propone opciones (ad_proposals) -> se elige una -> se crea en
-- Meta EN PAUSA (ad_campaigns.status = 'creating' -> 'review') -> una persona
-- la activa -> el piloto automatico diario la optimiza dentro de los topes
-- (max_daily_budget, max_change_pct) y deja registro de cada cambio
-- (ad_campaign_events). Las metricas siguen entrando por la sync de Meta
-- (meta_insights_daily, por campaign_id) y por ad_campaign_ads.stats.

create table if not exists public.ad_proposals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  -- lo que se le pidio a la IA (objetivo, video, presupuesto, indicaciones)
  request jsonb not null,
  -- { summary, options: [...] } tal como lo devolvio la IA (validado)
  result jsonb not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ad_proposals_client_idx on public.ad_proposals (client_id, created_at desc);

create table if not exists public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  ad_account_asset_id uuid references public.meta_assets(id) on delete set null,
  proposal_id uuid references public.ad_proposals(id) on delete set null,
  -- fila en la lista de campañas del cliente (tabla campaigns)
  campaign_id uuid references public.campaigns(id) on delete set null,
  name text not null,
  objective text not null check (objective in ('whatsapp', 'video_views', 'traffic')),
  status text not null default 'creating'
    check (status in ('creating', 'review', 'active', 'paused', 'ended', 'failed')),
  -- la opcion elegida: publico, textos, piezas, por que, resultado esperado
  spec jsonb not null,
  currency text not null default 'ARS',
  daily_budget numeric(14,2) not null,
  end_date date,
  -- tope de gasto total opcional: al llegar, el piloto automatico la pausa
  total_budget numeric(14,2),
  autopilot boolean not null default true,
  max_daily_budget numeric(14,2) not null,
  max_change_pct int not null default 20 check (max_change_pct between 5 and 50),
  meta_campaign_id text,
  meta_adset_id text,
  -- paso en el que va la creacion en Meta (para mostrar progreso y reintentar)
  progress text,
  last_error text,
  stats jsonb,
  stats_updated_at timestamptz,
  last_optimized_at timestamptz,
  last_budget_change_at timestamptz,
  activated_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ad_campaigns_client_idx on public.ad_campaigns (client_id, created_at desc);
create index if not exists ad_campaigns_status_idx on public.ad_campaigns (status);

create table if not exists public.ad_campaign_ads (
  id uuid primary key default gen_random_uuid(),
  ad_campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  position int not null default 0,
  source text not null check (source in ('instagram_post', 'facebook_post', 'library_video')),
  -- id del post de Instagram / Facebook, o id de content_files
  source_ref text not null,
  label text,
  primary_text text,
  headline text,
  meta_video_id text,
  meta_creative_id text,
  meta_ad_id text,
  status text not null default 'pending' check (status in ('pending', 'active', 'paused', 'failed')),
  stats jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ad_campaign_ads_campaign_idx on public.ad_campaign_ads (ad_campaign_id, position);

create table if not exists public.ad_campaign_events (
  id uuid primary key default gen_random_uuid(),
  ad_campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  -- created, activated, paused, budget, ad_paused, ad_resumed, optimization, ended, error
  kind text not null,
  message text not null,
  details jsonb,
  -- null = lo hizo la IA (piloto automatico)
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ad_campaign_events_campaign_idx on public.ad_campaign_events (ad_campaign_id, created_at desc);
