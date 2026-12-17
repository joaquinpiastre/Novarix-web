-- Campañas automáticas en Meta Ads y Google Ads.
--
-- Las métricas NO se guardan: el panel las pide en vivo a Meta y a Google
-- cada vez que se abren (con un caché corto en memoria). En la base queda solo
-- lo propio del panel: qué cuenta publicitaria es de qué cliente, los
-- borradores e IDs externos de las campañas, la ficha de marca, las
-- recomendaciones del optimizador, la configuración del piloto automático y
-- el registro de auditoría (audit_log, que ya existía).

-- ---------------------------------------------------------------------------
-- Cuentas publicitarias vinculadas a cada cliente. Ningún token acá:
-- - Meta ("client_connection"): usa el token cifrado de la conexión de
--   Facebook del cliente (meta_connections, "Conectar con Facebook"), por
--   medio de meta_asset_id (la cuenta elegida en "Elegir cuentas").
-- - Google ("mcc"): usa las credenciales GOOGLE_ADS_* (entorno) y la cuenta
--   administradora de Novarix.
create table if not exists public.ad_accounts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  platform text not null check (platform in ('meta', 'google')),
  -- Meta: id de la cuenta sin "act_". Google: customer id sin guiones.
  external_id text not null,
  name text,
  currency text,
  timezone text,
  access text not null check (access in ('client_connection', 'mcc')),
  meta_asset_id uuid references public.meta_assets(id) on delete set null,
  -- Solo Meta: página de Facebook e Instagram con los que se publican los anuncios.
  meta_page_id text,
  meta_page_name text,
  meta_instagram_id text,
  status text not null default 'ok' check (status in ('ok', 'error')),
  last_error text,
  last_checked_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  -- Una cuenta publicitaria pertenece a un solo cliente.
  unique (platform, external_id)
);
create index if not exists ad_accounts_client_idx on public.ad_accounts (client_id);

-- ---------------------------------------------------------------------------
-- Ficha de marca: se amplía el kit de marca que ya existía (tono de voz,
-- colores...). El rubro sigue en clients.industry. La IA la usa siempre.
alter table public.brand_kits
  add column if not exists ideal_audience text,
  add column if not exists star_products text,
  add column if not exists differentiators text,
  add column if not exists banned_words text[] not null default '{}',
  add column if not exists historical_results text;

-- ---------------------------------------------------------------------------
-- Campañas: la misma tabla de "Campañas IA", generalizada a Meta y Google.
-- Las campañas nuevas guardan el borrador editable en `draft` (JSON validado
-- con zod en lib/ads/draft.ts) y los IDs externos en `external`. Las
-- anteriores (spec + ad_campaign_ads) siguen funcionando igual.
alter table public.ad_campaigns
  add column if not exists platform text not null default 'meta',
  add column if not exists ad_account_id uuid references public.ad_accounts(id) on delete set null,
  add column if not exists draft jsonb,
  add column if not exists external jsonb not null default '{}',
  add column if not exists budget_mode text not null default 'daily',
  add column if not exists start_date date;

alter table public.ad_campaigns drop constraint if exists ad_campaigns_platform_check;
alter table public.ad_campaigns add constraint ad_campaigns_platform_check check (platform in ('meta', 'google'));
alter table public.ad_campaigns drop constraint if exists ad_campaigns_budget_mode_check;
alter table public.ad_campaigns add constraint ad_campaigns_budget_mode_check check (budget_mode in ('daily', 'total'));

alter table public.ad_campaigns drop constraint if exists ad_campaigns_objective_check;
alter table public.ad_campaigns add constraint ad_campaigns_objective_check
  check (objective in ('whatsapp', 'video_views', 'traffic', 'sales', 'leads', 'awareness'));

alter table public.ad_campaigns drop constraint if exists ad_campaigns_status_check;
alter table public.ad_campaigns add constraint ad_campaigns_status_check
  check (status in ('draft', 'creating', 'review', 'active', 'paused', 'ended', 'failed'));

alter table public.ad_campaigns alter column spec set default '{}'::jsonb;

-- El piloto automático ahora es por cliente (ads_client_settings), apagado
-- por defecto y solo lo prende un admin. Se apaga el piloto viejo de cada
-- campaña: la revisión diaria sigue aplicando sus topes duros (fecha de fin y
-- gasto total), pero ya no cambia presupuestos ni anuncios por su cuenta.
alter table public.ad_campaigns alter column autopilot set default false;
update public.ad_campaigns set autopilot = false where autopilot = true;

create index if not exists ad_campaigns_account_idx on public.ad_campaigns (ad_account_id);

-- ---------------------------------------------------------------------------
-- Imágenes y videos de la Biblioteca ya subidos a una cuenta de Meta (para no
-- subir dos veces el mismo archivo).
create table if not exists public.ad_creative_uploads (
  id uuid primary key default gen_random_uuid(),
  content_file_id uuid not null references public.content_files(id) on delete cascade,
  ad_account_id uuid not null references public.ad_accounts(id) on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  image_hash text,
  video_id text,
  -- miniatura del video, subida como imagen (Meta la pide en el anuncio)
  thumb_hash text,
  created_at timestamptz not null default now(),
  unique (content_file_id, ad_account_id)
);

-- ---------------------------------------------------------------------------
-- Configuración por cliente: presupuesto mensual, piloto automático y reporte semanal.
create table if not exists public.ads_client_settings (
  client_id uuid primary key references public.clients(id) on delete cascade,
  -- tope de gasto del mes en la moneda de sus cuentas publicitarias (null = sin tope cargado)
  monthly_budget numeric(14,2),
  autopilot_enabled boolean not null default false,
  max_change_pct int not null default 20 check (max_change_pct between 5 and 50),
  -- gasto mínimo para juzgar un anuncio (null = se calcula solo)
  min_spend_to_judge numeric(14,2),
  weekly_report boolean not null default true,
  weekly_report_share boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Una sola fila: apagado de emergencia de todos los pilotos automáticos.
create table if not exists public.ads_global_settings (
  id int primary key default 1 check (id = 1),
  autopilot_kill boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.ads_global_settings (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Optimizador: cada análisis (botón o diario) y las recomendaciones que deja.
create table if not exists public.ad_analyses (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  source text not null check (source in ('manual', 'scheduled')),
  summary text,
  -- ideas de la IA que no son acciones automáticas (públicos, creativos...)
  suggestions jsonb not null default '[]',
  -- totales de 3/7/14 días por plataforma (para auditar el análisis)
  stats jsonb not null default '{}',
  errors jsonb not null default '[]',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ad_analyses_client_idx on public.ad_analyses (client_id, created_at desc);

create table if not exists public.ad_recommendations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  analysis_id uuid references public.ad_analyses(id) on delete set null,
  ad_account_id uuid references public.ad_accounts(id) on delete cascade,
  platform text not null check (platform in ('meta', 'google')),
  kind text not null check (kind in ('pause_ad', 'pause_campaign', 'raise_budget', 'lower_budget', 'add_negative', 'rotate_creative')),
  -- a qué se aplica: anuncio, conjunto/grupo, campaña o presupuesto de Google
  target_level text not null,
  target_id text not null,
  target_name text,
  campaign_external_id text,
  campaign_name text,
  current_value numeric(14,2),
  proposed_value numeric(14,2),
  -- datos extra para ejecutarla (ej: el término de búsqueda para una negativa)
  payload jsonb not null default '{}',
  -- regla que la generó, con los números
  reason text not null,
  -- explicación en lenguaje simple (IA)
  explanation text,
  metrics jsonb not null default '{}',
  source text not null default 'rule' check (source in ('rule', 'cap')),
  status text not null default 'pending' check (status in ('pending', 'applied', 'dismissed', 'failed', 'expired')),
  auto boolean not null default false,
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists ad_recommendations_client_idx on public.ad_recommendations (client_id, status, created_at desc);
create index if not exists ad_recommendations_target_idx on public.ad_recommendations (target_id, kind, status);

-- ---------------------------------------------------------------------------
-- Reportes: el semanal automático usa la misma tabla que los de métricas.
alter table public.metrics_reports add column if not exists kind text not null default 'manual';
alter table public.metrics_reports drop constraint if exists metrics_reports_kind_check;
alter table public.metrics_reports add constraint metrics_reports_kind_check check (kind in ('manual', 'weekly'));
