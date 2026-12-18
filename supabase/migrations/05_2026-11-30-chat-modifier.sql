-- 19. Chat : corriger son propre message le jour même (30/11/2026)
alter table public.chat add column if not exists edited_at timestamptz;

create or replace function public.edit_chat(p_id bigint, p_body text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare m public.chat; t text; ts timestamptz := now();
begin
  select * into m from public.chat where id = p_id for update;
  if m.id is null then raise exception 'Message introuvable'; end if;
  if not public.is_member() or m.by_user is distinct from auth.uid() then raise exception 'Vous ne pouvez modifier que vos messages'; end if;
  if (m.at at time zone 'Europe/Paris')::date <> (now() at time zone 'Europe/Paris')::date then raise exception 'Seuls les messages du jour peuvent être modifiés'; end if;
  t := btrim(coalesce(p_body, ''));
  if t = '' then raise exception 'Message vide'; end if;
  update public.chat set body = left(t, 1000), edited_at = ts where id = p_id;
  return ts;
end $$;
revoke execute on function public.edit_chat(bigint, text) from public, anon;
grant execute on function public.edit_chat(bigint, text) to authenticated;
