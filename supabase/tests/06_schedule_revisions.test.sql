begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(8);

insert into auth.users (id, email) values
  ('f0000000-0000-4000-8000-0000000000a1', 'owner-f1@test.local'),
  ('f0000000-0000-4000-8000-0000000000b1', 'owner-f2@test.local');
insert into barbershops (id, slug, name) values
  ('f0000000-0000-4000-8000-000000000001', 'rev-uno', 'Uno'),
  ('f0000000-0000-4000-8000-000000000002', 'rev-dos', 'Dos');
insert into barbershop_members (barbershop_id, user_id, role) values
  ('f0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-0000000000a1', 'staff'),
  ('f0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-0000000000b1', 'owner');

select ok(not has_table_privilege('anon', 'schedule_revisions', 'select'), 'anon no lee las revisiones');
select ok(not has_table_privilege('authenticated', 'schedule_revisions', 'insert, update, delete'),
  'El panel no puede escribirlas directamente');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'schedule_revisions'),
  'Se publican en tiempo real');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
insert into time_blocks (id, barbershop_id, starts_at, ends_at) values
  ('f0000000-0000-4000-8000-0000000000c1', 'f0000000-0000-4000-8000-000000000001', now() + interval '1 day', now() + interval '25 hours');
select is((select revision from schedule_revisions), 1::bigint, 'Un barbero crea un bloqueo: primera revisión');
delete from time_blocks where id = 'f0000000-0000-4000-8000-0000000000c1';
select is((select revision from schedule_revisions), 2::bigint, 'Quitar el bloqueo también avisa');

select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
select is((select count(*)::int from schedule_revisions), 0, 'Otra barbería no ve la revisión');
insert into schedule_overrides (barbershop_id, date, is_closed) values ('f0000000-0000-4000-8000-000000000002', current_date + 5, true);
select is((select count(*)::int from schedule_revisions), 1, 'Un día especial avisa solo a su barbería');
reset role;

select lives_ok($$delete from barbershops where id = 'f0000000-0000-4000-8000-000000000002'$$,
  'Borrar una barbería con agenda no falla por el aviso');

select * from finish();
rollback;
