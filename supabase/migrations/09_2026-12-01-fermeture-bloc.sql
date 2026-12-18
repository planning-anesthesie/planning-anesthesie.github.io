-- 21. Fermeture du bloc sur un jour par le secrétariat ou l'administrateur (01/12/2026)
create or replace function public.set_bloc_closure(p_day date, p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare cl jsonb; why text;
begin
  if not (public.is_secretary() or public.is_admin()) then raise exception 'Réservé au secrétariat'; end if;
  if p_kind not in ('inst','staff','') then raise exception 'Type de fermeture inconnu'; end if;
  select coalesce(data->'closures','[]'::jsonb) into cl from public.service_state where id = 1 for update;
  select coalesce(jsonb_agg(c), '[]'::jsonb) into cl from jsonb_array_elements(cl) c
    where not (c->>'r' = 'bloc' and c->>'from' = p_day::text and coalesce(c->>'to', c->>'from') = p_day::text);
  if p_kind <> '' then
    why := case p_kind when 'inst' then 'Fermeture institutionnelle' else 'Bloc fermé : personne disponible' end;
    cl := cl || jsonb_build_array(jsonb_build_object('r','bloc','from',p_day::text,'to',p_day::text,'why',why,'kind',p_kind));
  end if;
  update public.service_state set data = jsonb_set(data, '{closures}', cl), updated_at = now(), updated_by = auth.uid() where id = 1;
end $$;
revoke all on function public.set_bloc_closure(date, text) from public, anon;
grant execute on function public.set_bloc_closure(date, text) to authenticated;
