-- 24. Alertes du chef de service au référent (02/12/2026)
create or replace function public.is_chief() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'chief' and active);
$$;
grant execute on function public.is_chief() to authenticated;
create table if not exists public.alerts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  by_name text,
  day date,
  msg text not null check (char_length(msg) between 1 and 300),
  status text not null default 'open' check (status in ('open','done')),
  done_at timestamptz,
  done_by uuid references auth.users(id) on delete set null,
  done_name text
);
alter table public.alerts enable row level security;
revoke all on public.alerts from anon;
grant select on public.alerts to authenticated;
grant select on public.alerts to service_role;
drop policy if exists p_alerts_select on public.alerts;
create policy p_alerts_select on public.alerts for select to authenticated using (public.is_admin() or public.is_chief());
create or replace function public.create_alert(p_day date, p_msg text) returns bigint
language plpgsql security definer set search_path = public as $$
declare nid bigint; nm text; m text := btrim(coalesce(p_msg,''));
begin
  if not (public.is_chief() or public.is_admin()) then raise exception 'Réservé au chef de service'; end if;
  if m = '' then raise exception 'Message vide'; end if;
  select coalesce(nullif(display_name,''), split_part(email,'@',1)) into nm from public.profiles where id = auth.uid();
  insert into public.alerts(created_by, by_name, day, msg) values (auth.uid(), nm, p_day, left(m, 300)) returning id into nid;
  return nid;
end $$;
create or replace function public.set_alert_done(p_id bigint, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if not public.is_admin() then raise exception 'Réservé au référent'; end if;
  select coalesce(nullif(display_name,''), split_part(email,'@',1)) into nm from public.profiles where id = auth.uid();
  update public.alerts set status = case when p_done then 'done' else 'open' end,
    done_at = case when p_done then now() end, done_by = case when p_done then auth.uid() end, done_name = case when p_done then nm end
    where id = p_id;
end $$;
create or replace function public.delete_alert(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.alerts where id = p_id and (public.is_admin() or (created_by = auth.uid() and status = 'open'));
end $$;
revoke all on function public.create_alert(date, text), public.set_alert_done(bigint, boolean), public.delete_alert(bigint) from public, anon;
grant execute on function public.create_alert(date, text), public.set_alert_done(bigint, boolean), public.delete_alert(bigint) to authenticated;
do $$ begin
  alter publication supabase_realtime add table public.alerts;
exception when others then null; end $$;
