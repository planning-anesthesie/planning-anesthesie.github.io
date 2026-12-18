-- Notifications de rappel (à exécuter une fois, peut être relancé sans risque)
create table if not exists public.push_subs (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists push_subs_sel on public.push_subs;
drop policy if exists push_subs_ins on public.push_subs;
drop policy if exists push_subs_del on public.push_subs;
create policy push_subs_sel on public.push_subs for select to authenticated using (user_id = auth.uid());
create policy push_subs_ins on public.push_subs for insert to authenticated with check (user_id = auth.uid() and public.is_member());
create policy push_subs_del on public.push_subs for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.push_subs to authenticated;
grant usage, select on sequence public.push_subs_id_seq to authenticated;

create table if not exists public.push_cfg (
  id int primary key check (id = 1),
  public_key text, private_key text, last_run date
);
alter table public.push_cfg enable row level security;
revoke all on public.push_cfg from anon, authenticated;

-- envoi automatique chaque jour à 17 h UTC (18 h en hiver, 19 h en été)
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('rappels-planning') where exists (select 1 from cron.job where jobname = 'rappels-planning');
select cron.schedule('rappels-planning', '0 17 * * *', $$
  select net.http_post(
    url := 'https://rtnnmrkjeogftfbzjvjz.supabase.co/functions/v1/rappels',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb)
$$);

-- droits de la fonction « rappels » (nouveaux projets Supabase : droits explicites)
grant usage on schema public to service_role;
grant select on all tables in schema public to service_role;
grant all on public.push_cfg, public.push_subs to service_role;
grant usage, select on all sequences in schema public to service_role;
