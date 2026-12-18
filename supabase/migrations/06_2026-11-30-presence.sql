-- 20. Présence : pas d'alerte sur les autres appareils pendant qu'on utilise l'appli (30/11/2026)
create table if not exists public.presence (
  user_id uuid primary key default auth.uid(),
  at timestamptz not null default now()
);
alter table public.presence enable row level security;
revoke all on public.presence from anon;
grant select, insert, update on public.presence to authenticated;
grant select on public.presence to service_role;
drop policy if exists p_presence_own on public.presence;
create policy p_presence_own on public.presence for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member());
