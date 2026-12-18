-- 26. Lien des internes : page sans compte, qui montre seulement les jours où la ligne Interne est programmée et qui est au bloc (09/12/2026)
create table if not exists public.intern_link (
  id int primary key default 1 check (id = 1),
  token text not null,
  created_at timestamptz not null default now()
);
alter table public.intern_link enable row level security;
revoke all on public.intern_link from public, anon, authenticated;
create or replace function public.rotate_intern_link() returns text
language plpgsql security definer set search_path = public as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.is_admin() then raise exception 'Réservé à l''administrateur'; end if;
  insert into public.intern_link(id, token, created_at) values (1, t, now())
    on conflict (id) do update set token = excluded.token, created_at = now();
  return t;
end $$;
create or replace function public.get_intern_link() returns text
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then (select token from public.intern_link where id = 1) end;
$$;
create or replace function public.intern_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st jsonb; tk text; res jsonb;
begin
  select token into tk from public.intern_link where id = 1;
  if tk is null or p_token is null or length(p_token) < 20 or p_token <> tk then raise exception 'Lien invalide ou expiré'; end if;
  select data into st from public.service_state where id = 1;
  with docs as (
    select d->>'id' id, d->>'name' name, coalesce((d->>'intern')::boolean, false) intern
    from jsonb_array_elements(coalesce(st->'docs', '[]'::jsonb)) d),
  posts as (
    select p->>'id' id, p->>'code' code, p->>'label' label, p->>'cat' cat
    from jsonb_array_elements(coalesce(st->'posts', '[]'::jsonb)) p),
  a as (
    select x.day, x.doc_id, x.post_id, x.note from public.assignments x
    where x.day between current_date - 1 and current_date + 92 and coalesce(x.post_id, '') <> ''),
  idays as (
    select a.day, jsonb_agg(jsonb_build_object(
      'who', coalesce(nullif(case when a.note ~ '^\s*\{' then (a.note::jsonb)->'_who'->>'n' end, ''), d.name),
      'posts', (select jsonb_agg(coalesce(p.code, s)) from unnest(string_to_array(a.post_id, '+')) s left join posts p on p.id = s))) interns
    from a join docs d on d.id = a.doc_id and d.intern group by a.day),
  team as (
    select a.day, jsonb_agg(jsonb_build_object('post', p.label, 'code', p.code, 'name', d.name) order by p.label, d.name) who
    from a join docs d on d.id = a.doc_id and not d.intern
    cross join lateral unnest(string_to_array(a.post_id, '+')) s
    join posts p on p.id = s and p.cat in ('travail', 'garde')
    group by a.day)
  select coalesce(jsonb_agg(jsonb_build_object('day', i.day, 'interns', i.interns, 'team', coalesce(t.who, '[]'::jsonb)) order by i.day), '[]'::jsonb)
    into res from idays i left join team t on t.day = i.day;
  return jsonb_build_object('days', res,
    'closures', (select coalesce(jsonb_agg(jsonb_build_object('r', c->>'r', 'from', c->>'from', 'to', coalesce(c->>'to', c->>'from'), 'why', c->>'why', 'note', c->>'note')), '[]'::jsonb)
      from jsonb_array_elements(coalesce(st->'closures', '[]'::jsonb)) c where coalesce(c->>'st', '') <> 'prop' and coalesce(c->>'to', c->>'from') >= (current_date - 1)::text),
    'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', r->>'id', 'name', r->>'name', 'on', r->'on')), '[]'::jsonb) from jsonb_array_elements(coalesce(st->'rooms', '[]'::jsonb)) r));
end $$;
revoke all on function public.rotate_intern_link() from public, anon;
revoke all on function public.get_intern_link() from public, anon;
revoke all on function public.intern_view(text) from public;
grant execute on function public.rotate_intern_link() to authenticated;
grant execute on function public.get_intern_link() to authenticated;
grant execute on function public.intern_view(text) to anon, authenticated;
