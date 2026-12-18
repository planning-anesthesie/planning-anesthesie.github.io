-- 23. Rôle Chef de service (lecture seule de tout le planning) (02/12/2026)
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','member','secretary','chief'));
