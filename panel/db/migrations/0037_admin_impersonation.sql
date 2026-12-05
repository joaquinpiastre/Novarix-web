-- "Entrar al perfil" de otra persona del equipo (solo administradores): la
-- sesion es de esa persona pero queda anotado que admin la abrio, para
-- mostrar el aviso, volver a la cuenta propia y dejarlo en la auditoria.
alter table public.sessions
  add column if not exists impersonator_id uuid references public.profiles(id) on delete cascade;
