-- 14. Réunions : nom et horaires (27/11/2026)
alter table public.assignments add column if not exists note text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'assignments_note_len') then
    alter table public.assignments add constraint assignments_note_len check (note is null or char_length(note) <= 400);
  end if;
end $$;
