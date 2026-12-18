-- 22. Note sur une fermeture du bloc (ex. lieu du bloc déporté) (01/12/2026)
create or replace function public.set_bloc_note(p_day date, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare cl jsonb; n text := left(btrim(coalesce(p_note,'')), 140);
begin
  if not (public.is_secretary() or public.is_admin()) then raise exception 'Réservé au secrétariat'; end if;
  select coalesce(data->'closures','[]'::jsonb) into cl from public.service_state where id = 1 for update;
  if not exists (select 1 from jsonb_array_elements(cl) c where c->>'r' = 'bloc' and c->>'from' = p_day::text and coalesce(c->>'to', c->>'from') = p_day::text) then
    raise exception 'Aucune fermeture du bloc ce jour'; end if;
  select coalesce(jsonb_agg(case when c->>'r' = 'bloc' and c->>'from' = p_day::text and coalesce(c->>'to', c->>'from') = p_day::text
    then (c - 'note') || case when n = '' then '{}'::jsonb else jsonb_build_object('note', n) end else c end), '[]'::jsonb)
    into cl from jsonb_array_elements(cl) c;
  update public.service_state set data = jsonb_set(data, '{closures}', cl), updated_at = now(), updated_by = auth.uid() where id = 1;
end $$;
revoke all on function public.set_bloc_note(date, text) from public, anon;
grant execute on function public.set_bloc_note(date, text) to authenticated;
