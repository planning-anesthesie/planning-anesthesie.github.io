-- 17. Modifications proposées par le secrétariat, validées par le médecin (30/11/2026)
create table if not exists public.change_requests (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  created_by uuid,
  by_name text,
  day date not null,
  doc_id text not null,
  old_post text,
  new_post text,
  note text check (note is null or char_length(note) <= 200),
  status text not null default 'proposed' check (status in ('proposed','accepted','refused','cancelled','stale')),
  decided_at timestamptz,
  decided_by uuid,
  decided_name text
);
create index if not exists change_requests_doc on public.change_requests (doc_id, status);
alter table public.change_requests enable row level security;
revoke all on public.change_requests from anon;
revoke insert, update, delete on public.change_requests from authenticated;
grant select on public.change_requests to authenticated;
grant select on public.change_requests to service_role;
drop policy if exists p_chg_select on public.change_requests;
create policy p_chg_select on public.change_requests for select to authenticated using (public.is_member());
alter table public.assignment_log add column if not exists chg_id bigint;

create or replace function public.guard_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
declare prev text; mine text;
begin
  if auth.uid() is null or public.is_admin() or coalesce(current_setting('planning.swap_id', true), '') <> '' or coalesce(current_setting('planning.chg_id', true), '') <> '' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if public.is_secretary() then
    if (tg_op <> 'INSERT' and not public.is_interim(old.doc_id)) or (tg_op <> 'DELETE' and not public.is_interim(new.doc_id)) then
      raise exception 'Les secrétaires ne modifient que les lignes d''intérimaires';
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  mine := public.my_doc();
  if tg_op = 'DELETE' then
    if mine is null or old.doc_id is distinct from mine then raise exception 'Vous ne pouvez modifier que votre ligne'; end if;
    if public.auto_parts(old.post_id) <> '' then raise exception 'Le bloc et la consultation sont gérés par l''administrateur'; end if;
    return old;
  end if;
  if mine is null or new.doc_id is distinct from mine then raise exception 'Vous ne pouvez modifier que votre ligne'; end if;
  if tg_op = 'UPDATE' and (new.day <> old.day or new.doc_id <> old.doc_id) then raise exception 'Modification interdite'; end if;
  select post_id into prev from public.assignments where day = new.day and doc_id = new.doc_id;
  if public.auto_parts(new.post_id) <> public.auto_parts(prev) then
    raise exception 'Le bloc et la consultation sont gérés par l''administrateur';
  end if;
  return new;
end $$;

create or replace function public.log_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text; s bigint; c bigint;
begin
  select coalesce(nullif(display_name,''), email) into n from public.profiles where id = auth.uid();
  s := nullif(current_setting('planning.swap_id', true), '')::bigint;
  c := nullif(current_setting('planning.chg_id', true), '')::bigint;
  if tg_op = 'DELETE' then
    insert into public.assignment_log (day, doc_id, old_post, new_post, changed_by, changed_by_name, swap_id, chg_id)
    values (old.day, old.doc_id, old.post_id, null, auth.uid(), n, s, c);
    return old;
  elsif tg_op = 'UPDATE' and old.post_id is not distinct from new.post_id then
    return new;
  else
    insert into public.assignment_log (day, doc_id, old_post, new_post, changed_by, changed_by_name, swap_id, chg_id)
    values (new.day, new.doc_id, case when tg_op = 'UPDATE' then old.post_id end, new.post_id, auth.uid(), n, s, c);
    return new;
  end if;
end $$;

create or replace function public.propose_change(p_day date, p_doc text, p_new text, p_note text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare cur text; nid bigint; nm text;
begin
  if not (public.is_secretary() or public.is_admin()) then raise exception 'Réservé au secrétariat'; end if;
  if public.is_interim(p_doc) or not exists (select 1 from public.service_state s, jsonb_array_elements(coalesce(s.data->'docs','[]'::jsonb)) x where x->>'id' = p_doc) then
    raise exception 'Médecin inconnu';
  end if;
  select post_id into cur from public.assignments where day = p_day and doc_id = p_doc;
  if coalesce(cur, '') = coalesce(nullif(p_new, ''), '') then raise exception 'Aucun changement par rapport au planning actuel'; end if;
  select coalesce(nullif(display_name,''), split_part(email,'@',1)) into nm from public.profiles where id = auth.uid();
  update public.change_requests set status = 'cancelled', decided_at = now(), decided_by = auth.uid(), decided_name = nm
    where day = p_day and doc_id = p_doc and status = 'proposed';
  insert into public.change_requests (created_by, by_name, day, doc_id, old_post, new_post, note)
  values (auth.uid(), nm, p_day, p_doc, cur, nullif(p_new, ''), nullif(left(coalesce(p_note, ''), 200), ''))
  returning id into nid;
  return nid;
end $$;

create or replace function public.respond_change(p_id bigint, p_accept boolean) returns text
language plpgsql security definer set search_path = public as $$
declare r public.change_requests; cur text; nm text;
begin
  select * into r from public.change_requests where id = p_id for update;
  if r.id is null then raise exception 'Proposition introuvable'; end if;
  if r.status <> 'proposed' then raise exception 'Cette proposition n''est plus en attente'; end if;
  if not public.is_member() or (public.my_doc() is distinct from r.doc_id and not public.is_admin()) then raise exception 'Seul le médecin concerné peut répondre'; end if;
  select coalesce(nullif(display_name,''), split_part(email,'@',1)) into nm from public.profiles where id = auth.uid();
  if not p_accept then
    update public.change_requests set status = 'refused', decided_at = now(), decided_by = auth.uid(), decided_name = nm where id = p_id;
    return 'refused';
  end if;
  select post_id into cur from public.assignments where day = r.day and doc_id = r.doc_id;
  if coalesce(cur, '') <> coalesce(r.old_post, '') then
    update public.change_requests set status = 'stale', decided_at = now(), decided_by = auth.uid(), decided_name = nm where id = p_id;
    return 'stale';
  end if;
  perform set_config('planning.chg_id', p_id::text, true);
  if r.new_post is null then
    delete from public.assignments where day = r.day and doc_id = r.doc_id;
  else
    insert into public.assignments (day, doc_id, post_id, updated_by, updated_at) values (r.day, r.doc_id, r.new_post, auth.uid(), now())
    on conflict (day, doc_id) do update set post_id = excluded.post_id, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform set_config('planning.chg_id', '', true);
  update public.change_requests set status = 'accepted', decided_at = now(), decided_by = auth.uid(), decided_name = nm where id = p_id;
  return 'accepted';
end $$;

create or replace function public.cancel_change(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare r public.change_requests;
begin
  select * into r from public.change_requests where id = p_id for update;
  if r.id is null or r.status <> 'proposed' then raise exception 'Cette proposition n''est plus en attente'; end if;
  if r.created_by is distinct from auth.uid() and not public.is_admin() then raise exception 'Seul l''auteur peut annuler'; end if;
  update public.change_requests set status = 'cancelled', decided_at = now(), decided_by = auth.uid() where id = p_id;
  return 'cancelled';
end $$;
revoke execute on function public.propose_change(date, text, text, text), public.respond_change(bigint, boolean), public.cancel_change(bigint) from public, anon;
grant execute on function public.propose_change(date, text, text, text), public.respond_change(bigint, boolean), public.cancel_change(bigint) to authenticated;
do $$ begin
  alter publication supabase_realtime add table public.change_requests;
exception when others then null; end $$;
