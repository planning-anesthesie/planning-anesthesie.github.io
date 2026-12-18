-- 15. Discussion d'équipe (30/11/2026)
create table if not exists public.chat (
  id bigserial primary key,
  at timestamptz not null default now(),
  by_user uuid not null default auth.uid(),
  by_name text,
  body text not null check (char_length(body) between 1 and 1000)
);
create index if not exists chat_at on public.chat (at desc);
create or replace function public.chat_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.by_user := auth.uid();
  new.at := now();
  select coalesce(nullif(display_name,''), split_part(email,'@',1)) into new.by_name from public.profiles where id = auth.uid();
  return new;
end $$;
drop trigger if exists chat_name on public.chat;
create trigger chat_name before insert on public.chat for each row execute function public.chat_name();
alter table public.chat enable row level security;
revoke all on public.chat from anon;
grant select, insert, delete on public.chat to authenticated;
grant usage, select on sequence public.chat_id_seq to authenticated;
drop policy if exists p_chat_select on public.chat;
create policy p_chat_select on public.chat for select to authenticated using (public.is_member());
drop policy if exists p_chat_insert on public.chat;
create policy p_chat_insert on public.chat for insert to authenticated with check (public.is_member());
drop policy if exists p_chat_delete on public.chat;
create policy p_chat_delete on public.chat for delete to authenticated using (public.is_member() and (by_user = auth.uid() or public.is_admin()));
grant select on public.chat to service_role;
do $$ begin
  alter publication supabase_realtime add table public.chat;
exception when others then null; end $$;
-- 16. Chat : seuls les messages du jour peuvent être supprimés (30/11/2026)
drop policy if exists p_chat_delete on public.chat;
create policy p_chat_delete on public.chat for delete to authenticated using (public.is_member() and (by_user = auth.uid() or public.is_admin()) and (at at time zone 'Europe/Paris')::date = (now() at time zone 'Europe/Paris')::date);
