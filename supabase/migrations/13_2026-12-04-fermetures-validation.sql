-- 25. Fermetures : la secrétaire place les fermetures institutionnelles (bloc ou salle) ; le chef de service valide celles proposées par le référent (04/12/2026)
create or replace function public.set_closure(p_day date, p_r text, p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare cl jsonb; st jsonb;
begin
  if not (public.is_secretary() or public.is_admin()) then raise exception 'Réservé au secrétariat'; end if;
  if p_kind not in ('inst','') then raise exception 'Type de fermeture inconnu'; end if;
  select data into st from public.service_state where id = 1 for update;
  if p_r <> 'bloc' and not exists (select 1 from jsonb_array_elements(coalesce(st->'rooms','[]'::jsonb)) x where x->>'id' = p_r) then
    raise exception 'Salle inconnue'; end if;
  select coalesce(jsonb_agg(c), '[]'::jsonb) into cl from jsonb_array_elements(coalesce(st->'closures','[]'::jsonb)) c
    where not (c->>'r' = p_r and c->>'from' = p_day::text and coalesce(c->>'to', c->>'from') = p_day::text and coalesce(c->>'kind','') <> 'staff');
  if p_kind = 'inst' then
    cl := cl || jsonb_build_array(jsonb_build_object('r',p_r,'from',p_day::text,'to',p_day::text,'why','Fermeture institutionnelle','kind','inst'));
  end if;
  update public.service_state set data = jsonb_set(data, '{closures}', cl), updated_at = now(), updated_by = auth.uid() where id = 1;
end $$;
revoke all on function public.set_closure(date, text, text) from public, anon;
grant execute on function public.set_closure(date, text, text) to authenticated;
create or replace function public.decide_closure(p_day date, p_r text, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare cl jsonb; nm text; why text;
begin
  if not public.is_chief() then raise exception 'Réservé au chef de service'; end if;
  select coalesce(data->'closures','[]'::jsonb) into cl from public.service_state where id = 1 for update;
  if not exists (select 1 from jsonb_array_elements(cl) c where c->>'r' = p_r and c->>'from' = p_day::text and c->>'st' = 'prop') then
    raise exception 'Proposition introuvable (déjà traitée ?)'; end if;
  select coalesce(nullif(display_name,''), split_part(email,'@',1)) into nm from public.profiles where id = auth.uid();
  why := case when p_r = 'bloc' then 'Bloc fermé' else 'Salle fermée' end || ' : personne disponible';
  if p_ok then
    select coalesce(jsonb_agg(case when c->>'r' = p_r and c->>'from' = p_day::text and c->>'st' = 'prop'
      then (c - 'st') || jsonb_build_object('why', why, 'ok_by', nm) else c end), '[]'::jsonb) into cl from jsonb_array_elements(cl) c;
  else
    select coalesce(jsonb_agg(c), '[]'::jsonb) into cl from jsonb_array_elements(cl) c
      where not (c->>'r' = p_r and c->>'from' = p_day::text and c->>'st' = 'prop');
  end if;
  update public.service_state set data = jsonb_set(data, '{closures}', cl), updated_at = now(), updated_by = auth.uid() where id = 1;
end $$;
revoke all on function public.decide_closure(date, text, boolean) from public, anon;
grant execute on function public.decide_closure(date, text, boolean) to authenticated;
drop function if exists public.set_bloc_closure(date, text);
