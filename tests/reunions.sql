-- Alertes et rappels de réunion (migration 15), sur la base vierge construite par tests/base-vierge.sh :
--   psql "$PGURL/planning_test" -v ON_ERROR_STOP=1 -f tests/reunions.sql
-- Tout est annulé à la fin (rollback).
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-000000000001', 'admin@exemple.fr'), ('00000000-0000-0000-0000-000000000002', 'medecin@exemple.fr'),
  ('00000000-0000-0000-0000-000000000003', 'autre@exemple.fr');
insert into public.profiles(id, email) select id, email from auth.users on conflict do nothing;
update public.profiles set active = true, role = case when email like 'admin%' then 'admin' else 'member' end,
  doc_id = case when email like 'medecin%' then 'd1' when email like 'autre%' then 'd2' end;
insert into public.service_state(id, data) values (1, '{}') on conflict (id) do nothing;
update public.service_state set data = '{"docs":[{"id":"d1","name":"A"},{"id":"d2","name":"B"}],"posts":[{"id":"reu","code":"RÉU"},{"id":"b1","auto":true}]}' where id = 1;

create function pg_temp.qui(n int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || n, true) $$;
create function pg_temp.dus(p timestamptz) returns text language sql as $$
  select coalesce(string_agg((j->>'kind') || ':' || right(j->>'user', 1), ',' order by j->>'kind', j->>'user'), '') from public.meeting_due(p) j $$;
create function pg_temp.verif(nom text, obtenu text, attendu text) returns void language plpgsql as $$
begin
  if obtenu is distinct from attendu then raise exception '% : obtenu [%], attendu [%]', nom, obtenu, attendu; end if;
  raise notice 'ok  %', nom;
end $$;
-- jour + heure de Paris
create function pg_temp.h(j int, t time) returns timestamptz language sql as $$
  select (((now() at time zone 'Europe/Paris')::date + j) + t) at time zone 'Europe/Paris' $$;
create function pg_temp.jj(j int) returns date language sql as $$ select (now() at time zone 'Europe/Paris')::date + j $$;

do $$ begin
  perform pg_temp.qui(1);
  -- ajout par l'administrateur, en trois enregistrements : une seule alerte
  insert into public.assignments(day, doc_id, post_id) values (pg_temp.jj(10), 'd1', 'b1+reu');
  update public.assignments set note = '{"reu":{"n":"Staff"}}' where day = pg_temp.jj(10) and doc_id = 'd1';
  update public.assignments set note = '{"reu":{"n":"Staff","t":"14:00–16:00"}}' where day = pg_temp.jj(10) and doc_id = 'd1';
  perform pg_temp.verif('pas d''alerte pendant la saisie', pg_temp.dus(now() + interval '1 min'), '');
  perform pg_temp.verif('nouvelle réunion', pg_temp.dus(now() + interval '3 min'), 'new:2');
  perform pg_temp.verif('jamais deux fois', pg_temp.dus(now() + interval '8 min'), '');
  update public.assignments set note = '{"reu":{"n":"Staff","t":"15:00"}}' where doc_id = 'd1';
  perform pg_temp.verif('réunion modifiée', pg_temp.dus(now() + interval '3 min'), 'changed:2');
  update public.assignments set post_id = 'b1' where doc_id = 'd1';
  update public.assignments set post_id = 'b1+reu' where doc_id = 'd1';
  perform pg_temp.verif('retirée puis remise : rien', pg_temp.dus(now() + interval '3 min'), '');
  -- rappels à l'heure de Paris
  perform pg_temp.verif('veille avant 18 h', pg_temp.dus(pg_temp.h(9, '17:55')), '');
  perform pg_temp.verif('veille 18 h', pg_temp.dus(pg_temp.h(9, '18:00')), 'eve:2');
  perform pg_temp.verif('veille une seule fois', pg_temp.dus(pg_temp.h(9, '18:05')), '');
  perform pg_temp.verif('plus d''une heure avant', pg_temp.dus(pg_temp.h(10, '13:55')), '');
  perform pg_temp.verif('une heure avant', pg_temp.dus(pg_temp.h(10, '14:00')), 'soon:2');
  perform pg_temp.verif('une heure avant, une seule fois', pg_temp.dus(pg_temp.h(10, '14:05')), '');
  -- annulation
  delete from public.assignments where doc_id = 'd1';
  perform pg_temp.verif('réunion annulée', pg_temp.dus(now() + interval '3 min'), 'cancelled:2');
  -- réunion saisie par l'intéressé : pas d'alerte, mais des rappels ; sans horaire : le matin même
  perform pg_temp.qui(3);
  insert into public.assignments(day, doc_id, post_id) values (pg_temp.jj(12), 'd2', 'reu');
  perform pg_temp.verif('sa propre réunion : pas d''alerte', pg_temp.dus(now() + interval '3 min'), '');
  perform pg_temp.verif('sans horaire : le matin', pg_temp.dus(pg_temp.h(12, '07:00')), 'today:3');
  -- choix personnels, puis réglage du service
  update public.profiles set prefs = '{"reu":{"eve":false,"mn":15}}' where doc_id = 'd2';
  insert into public.assignments(day, doc_id, post_id, note) values (pg_temp.jj(14), 'd2', 'reu', '{"reu":{"t":"8:30–9:30"}}');
  perform pg_temp.verif('veille refusée par l''utilisateur', pg_temp.dus(pg_temp.h(13, '18:00')), '');
  perform pg_temp.verif('15 min : pas à 8 h', pg_temp.dus(pg_temp.h(14, '08:00')), '');
  perform pg_temp.verif('15 min : à 8 h 15', pg_temp.dus(pg_temp.h(14, '08:15')), 'soon:3');
  update public.profiles set prefs = '{"reu":{"eve":"?","mn":"abc"}}' where doc_id = 'd2';
  update public.service_state set data = data || '{"reu":{"h":20,"mn":30,"al":false}}' where id = 1;
  insert into public.assignments(day, doc_id, post_id, note) values (pg_temp.jj(16), 'd2', 'reu', '{"reu":{"t":"0:15"}}');
  perform pg_temp.verif('heure de la veille réglée', pg_temp.dus(pg_temp.h(15, '18:00')) || pg_temp.dus(pg_temp.h(15, '20:00')), 'eve:3');
  perform pg_temp.verif('réunion après minuit', pg_temp.dus(pg_temp.h(15, '23:45')), 'soon:3');
  perform pg_temp.qui(1);
  insert into public.assignments(day, doc_id, post_id) values (pg_temp.jj(18), 'd1', 'reu');
  perform pg_temp.verif('alertes coupées par le service', pg_temp.dus(now() + interval '3 min'), '');
  -- note illisible : l'enregistrement et les rappels continuent
  insert into public.assignments(day, doc_id, post_id, note) values (pg_temp.jj(20), 'd1', 'reu', 'texte libre');
  perform pg_temp.verif('note illisible', pg_temp.dus(pg_temp.h(20, '07:30')), 'today:2');
end $$;

-- droits : un médecin ne lit que ses alertes et ne peut pas appeler meeting_due
set local role authenticated;
select pg_temp.qui(3);
do $$ begin
  perform pg_temp.verif('alertes des autres invisibles', (select count(*)::text from public.meeting_alerts), '0');
  perform pg_temp.qui(2);
  perform pg_temp.verif('ses alertes visibles', (select count(*)::text from public.meeting_alerts), '3');
  begin
    perform public.meeting_due();
    raise exception 'meeting_due ouverte aux utilisateurs';
  exception when insufficient_privilege then raise notice 'ok  meeting_due réservée au serveur';
  end;
end $$;
rollback;
