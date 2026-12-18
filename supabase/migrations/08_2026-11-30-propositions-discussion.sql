-- 18. Discussion courte sur les propositions du secrétariat (30/11/2026)
alter table public.change_requests add column if not exists msgs jsonb not null default '[]'::jsonb;

create or replace function public.comment_change(p_id bigint, p_text text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.change_requests; t text; nm text;
begin
  select * into r from public.change_requests where id = p_id for update;
  if r.id is null then raise exception 'Proposition introuvable'; end if;
  if not public.is_member() or not (public.my_doc() is not distinct from r.doc_id or r.created_by = auth.uid() or public.is_admin() or public.is_secretary()) then
    raise exception 'Réservé au médecin concerné et au secrétariat';
  end if;
  t := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
  if t = '' then raise exception 'Message vide'; end if;
  if char_length(t) > 140 then raise exception 'Message trop long (140 caractères maximum)'; end if;
  if jsonb_array_length(r.msgs) >= 30 then raise exception 'Discussion trop longue : utilisez le chat'; end if;
  select coalesce(nullif(display_name,''), split_part(email,'@',1)) into nm from public.profiles where id = auth.uid();
  update public.change_requests
    set msgs = msgs || jsonb_build_array(jsonb_build_object('by', auth.uid(), 'name', nm, 'at', now(), 't', t))
    where id = p_id returning msgs into r.msgs;
  return r.msgs;
end $$;
revoke execute on function public.comment_change(bigint, text) from public, anon;
grant execute on function public.comment_change(bigint, text) to authenticated;
