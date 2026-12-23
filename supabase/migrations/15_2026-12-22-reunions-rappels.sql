-- 27. Réunions : alertes (ajoutée, modifiée, annulée) et rappels avant la réunion (22/12/2026)
-- Déployer d'abord la nouvelle version de la fonction « rappels », puis exécuter ce script (relançable sans risque).

-- Réunion contenue dans une case : null s'il n'y en a pas, sinon {"n": nom, "t": "14:00–16:00"}
create or replace function public.meeting_of(p_post text, p_note text) returns jsonb
language plpgsql immutable set search_path = public as $$
begin
  if p_post is null or not ('reu' = any(string_to_array(p_post, '+'))) then return null; end if;
  return coalesce(p_note::jsonb -> 'reu', '{}'::jsonb);
exception when others then return '{}'::jsonb;
end $$;

-- Changements à annoncer : une seule ligne en attente par case (nom puis horaires saisis à la suite = une alerte)
create table if not exists public.meeting_alerts (
  id bigint generated always as identity primary key,
  day date not null,
  doc_id text not null,
  before jsonb,
  after jsonb,
  kind text check (kind in ('new','changed','cancelled')),
  by_name text,
  at timestamptz not null default now(),
  sent_at timestamptz
);
create unique index if not exists meeting_alerts_wait on public.meeting_alerts (day, doc_id) where sent_at is null;
-- Rappels déjà envoyés (jamais deux fois le même ; un nouvel horaire donne un nouveau rappel)
create table if not exists public.meeting_sent (
  day date not null, doc_id text not null, user_id uuid not null, kind text not null, start_t text not null default '',
  at timestamptz not null default now(),
  primary key (day, doc_id, user_id, kind, start_t)
);
alter table public.meeting_alerts enable row level security;
alter table public.meeting_sent enable row level security;
revoke all on public.meeting_alerts, public.meeting_sent from anon, authenticated;
grant select on public.meeting_alerts to authenticated;
drop policy if exists p_meeting_alerts_select on public.meeting_alerts;
create policy p_meeting_alerts_select on public.meeting_alerts for select to authenticated
  using (public.is_member() and doc_id = public.my_doc());

-- Repère les réunions changées par quelqu'un d'autre que l'intéressé. Ne bloque jamais l'enregistrement du planning.
create or replace function public.log_meeting() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; k date; d text; nm text;
begin
  if tg_op <> 'INSERT' then o := public.meeting_of(old.post_id, old.note); k := old.day; d := old.doc_id; end if;
  if tg_op <> 'DELETE' then n := public.meeting_of(new.post_id, new.note); k := new.day; d := new.doc_id; end if;
  if o is not distinct from n or auth.uid() is null or k < (now() at time zone 'Europe/Paris')::date then return null; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and doc_id = d) then
    delete from public.meeting_alerts where day = k and doc_id = d and sent_at is null;
    return null;
  end if;
  select coalesce(nullif(display_name,''), split_part(email,'@',1)) into nm from public.profiles where id = auth.uid();
  insert into public.meeting_alerts (day, doc_id, before, by_name) values (k, d, o, nm)
    on conflict (day, doc_id) where sent_at is null do update set at = now(), by_name = excluded.by_name;
  return null;
exception when others then
  raise warning 'log_meeting : %', sqlerrm;
  return null;
end $$;
drop trigger if exists log_meeting on public.assignments;
create trigger log_meeting after insert or update or delete on public.assignments
  for each row execute function public.log_meeting();

-- Notifications à envoyer maintenant (appelée par la fonction « rappels » toutes les 5 minutes).
-- Chaque ligne renvoyée est aussitôt marquée comme envoyée.
-- Réglages : service_state.data.reu { al, eve, h, mn, hm }, remplacés par profiles.prefs.reu { eve, mn } si l'utilisateur a choisi.
create or replace function public.meeting_due(p_now timestamptz default now()) returns setof jsonb
language plpgsql security definer set search_path = public as $$
declare
  st jsonb; cfg jsonb; loc timestamp := p_now at time zone 'Europe/Paris'; td date;
  a record; r record; cur jsonb; kd text; s time; eve boolean; mn int; h int; hm int;
begin
  perform pg_advisory_xact_lock(727215);
  td := loc::date;
  select data into st from public.service_state where id = 1;
  cfg := coalesce(st->'reu', '{}'::jsonb);
  h := coalesce((cfg->>'h')::int, 18); hm := coalesce((cfg->>'hm')::int, 7);
  delete from public.meeting_alerts where day < td - 60;
  delete from public.meeting_sent where day < td - 60;

  -- 1) alertes : changements stables depuis 2 minutes
  for a in select * from public.meeting_alerts where sent_at is null and at <= p_now - interval '2 minutes' order by id loop
    cur := null;
    select public.meeting_of(x.post_id, x.note) into cur from public.assignments x where x.day = a.day and x.doc_id = a.doc_id;
    if cur is not distinct from a.before or a.day < td or not coalesce((cfg->>'al')::boolean, true)
      or exists (select 1 from jsonb_array_elements(coalesce(st->'docs', '[]'::jsonb)) d where d->>'id' = a.doc_id and coalesce((d->>'intern')::boolean, false)) then
      delete from public.meeting_alerts where id = a.id;
      continue;
    end if;
    kd := case when a.before is null then 'new' when cur is null then 'cancelled' else 'changed' end;
    update public.meeting_alerts set sent_at = p_now, after = cur, kind = kd where id = a.id;
    for r in select id from public.profiles where doc_id = a.doc_id and active and role <> 'secretary' loop
      return next jsonb_build_object('user', r.id, 'kind', kd, 'day', a.day, 'before', a.before, 'after', cur, 'by', a.by_name);
    end loop;
  end loop;

  -- 2) rappels : la veille, puis avant le début (ou le matin même si l'horaire n'est pas saisi)
  for r in
    select x.day, x.doc_id, public.meeting_of(x.post_id, x.note) m, p.id uid, coalesce(p.prefs->'reu', '{}'::jsonb) pr
    from public.assignments x join public.profiles p on p.doc_id = x.doc_id and p.active and p.role <> 'secretary'
    where x.day between td and td + 1 and public.meeting_of(x.post_id, x.note) is not null
      and not exists (select 1 from jsonb_array_elements(coalesce(st->'docs', '[]'::jsonb)) d where d->>'id' = x.doc_id and coalesce((d->>'intern')::boolean, false))
    order by x.day
  loop
    -- choix personnels : valeurs inattendues ignorées (elles ne doivent pas bloquer les rappels des autres)
    eve := case when r.pr->>'eve' in ('true','false') then (r.pr->>'eve')::boolean else coalesce((cfg->>'eve')::boolean, true) end;
    mn := case when r.pr->>'mn' ~ '^\d{1,4}$' then (r.pr->>'mn')::int else coalesce((cfg->>'mn')::int, 60) end;
    s := substring(r.m->>'t' from '^(([01]?\d|2[0-3]):[0-5]\d)')::time;
    kd := null;
    if mn > 0 and s is not null and loc >= r.day + s - make_interval(mins => mn) and loc < r.day + s then kd := 'soon';
    elsif mn > 0 and s is null and r.day = td and extract(hour from loc) between hm and hm + 1 then kd := 'today';
    elsif eve and r.day = td + 1 and extract(hour from loc) between h and h + 1 then kd := 'eve';
    end if;
    if kd is null then continue; end if;
    insert into public.meeting_sent (day, doc_id, user_id, kind, start_t)
      values (r.day, r.doc_id, r.uid, kd, case when kd = 'soon' then s::text else '' end) on conflict do nothing;
    if found then
      return next jsonb_build_object('user', r.uid, 'kind', kd, 'day', r.day, 'after', r.m, 'today', r.day = td);
    end if;
  end loop;
end $$;
revoke all on function public.meeting_of(text, text), public.log_meeting(), public.meeting_due(timestamptz) from public, anon, authenticated;
grant execute on function public.meeting_due(timestamptz) to service_role;

do $$ begin
  alter publication supabase_realtime add table public.meeting_alerts;
exception when others then null; end $$;

-- Passage toutes les 5 minutes (adresse du projet Supabase : la même que dans la migration 02)
select cron.unschedule('rappels-reunions') where exists (select 1 from cron.job where jobname = 'rappels-reunions');
select cron.schedule('rappels-reunions', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://rtnnmrkjeogftfbzjvjz.supabase.co/functions/v1/rappels',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"action":"reu"}'::jsonb)
$$);
