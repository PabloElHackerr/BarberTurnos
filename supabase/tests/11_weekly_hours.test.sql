-- =============================================================================
-- Pruebas: cambio de horario semanal y aviso de citas que quedan fuera (las carreras
-- reales están en tests/integration/schedule-races.test.ts)
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(13);

insert into auth.users (id, email) values
  ('ab000000-0000-4000-8000-0000000000a1', 'owner-w@test.local'),
  ('ab000000-0000-4000-8000-0000000000a2', 'staff-w@test.local');
insert into barbershops (id, slug, name) values ('ab000000-0000-4000-8000-000000000001', 'semanal-uno', 'Uno');
insert into barbershop_members (barbershop_id, user_id, role) values
  ('ab000000-0000-4000-8000-000000000001', 'ab000000-0000-4000-8000-0000000000a1', 'owner'),
  ('ab000000-0000-4000-8000-000000000001', 'ab000000-0000-4000-8000-0000000000a2', 'staff');
insert into staff (id, barbershop_id, display_name) values
  ('ab000000-0000-4000-8000-000000000011', 'ab000000-0000-4000-8000-000000000001', 'Barbero');
insert into services (id, barbershop_id, name, price, duration_min) values
  ('ab000000-0000-4000-8000-000000000021', 'ab000000-0000-4000-8000-000000000001', 'Corte', 25000, 30);
insert into staff_services (barbershop_id, staff_id, service_id) values
  ('ab000000-0000-4000-8000-000000000001', 'ab000000-0000-4000-8000-000000000011', 'ab000000-0000-4000-8000-000000000021');
insert into working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
select 'ab000000-0000-4000-8000-000000000001', 'ab000000-0000-4000-8000-000000000011', d, '09:00', '19:00'
from generate_series(0, 6) d;

create function pg_temp.day(p_days int) returns date language sql as $$select (now() at time zone 'America/Bogota')::date + p_days$$;
create function pg_temp.book(p_days int, p_hour text, p_outside boolean default false) returns uuid language sql as
  $$select (admin_create_booking('ab000000-0000-4000-8000-000000000001', 'ab000000-0000-4000-8000-000000000021',
    (pg_temp.day(p_days) + p_hour::time) at time zone 'America/Bogota', 'Cliente Prueba', '+573008000002',
    null, null, null, p_outside) ->> 'id')::uuid$$;
-- El mismo horario todos los días.
create function pg_temp.hours(p_from text, p_to text) returns jsonb language sql as
  $$select jsonb_agg(jsonb_build_object('weekday', d, 'start_time', p_from, 'end_time', p_to)) from generate_series(0, 6) d$$;
create function pg_temp.save(p_hours jsonb) returns int language sql as
  $$select admin_save_weekly_hours('ab000000-0000-4000-8000-000000000011', p_hours)$$;

select set_config('request.jwt.claims', '{"sub":"ab000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

create temp table ids (k text, id uuid);
insert into ids values
  ('temprano', pg_temp.book(3, '09:00')), ('tarde', pg_temp.book(3, '18:00')),
  ('extra', pg_temp.book(4, '21:00', true)), ('pasada', pg_temp.book(-7, '18:00', true)),
  ('cancelada', pg_temp.book(5, '18:00'));
select admin_update_booking_status(id, 'cancelled') from ids where k = 'cancelada';

select is(pg_temp.save(pg_temp.hours('09:00', '19:00')), 0, 'Guardar el mismo horario no avisa de nada');
select is(pg_temp.save(pg_temp.hours('09:00', '18:15')), 1,
  'Una cita que queda parcialmente fuera se cuenta; las pasadas, canceladas y "Fuera del horario" no');
select is((select status::text from bookings b join ids using (id) where k = 'tarde'), 'confirmed', 'Y no se cancela');
select is(pg_temp.save(pg_temp.hours('09:00', '18:00')), 0, 'La que ya estaba fuera no se vuelve a avisar');
select is(pg_temp.save(pg_temp.hours('09:00', '19:00')), 0, 'Ampliar el horario no avisa');
select is(pg_temp.save('[]'), 2, 'Cerrar toda la semana cuenta las dos citas que estaban dentro');
select is((select count(*)::int from working_hours where staff_id = 'ab000000-0000-4000-8000-000000000011'), 0, 'Y el horario quedó guardado');

select pg_temp.save(pg_temp.hours('09:00', '19:00'));
select admin_set_schedule_override('ab000000-0000-4000-8000-000000000001', pg_temp.day(3), false, '09:00', '19:00', 'Especial');
select is(pg_temp.save('[]'), 0, 'Un día especial manda sobre el semanal: sus citas no quedan fuera');

select pg_temp.save(pg_temp.hours('09:00', '19:00'));
select throws_ok($$select pg_temp.save('[{"weekday":1,"start_time":"15:00","end_time":"09:00"}]')$$, 'PT400', 'invalid_hours', 'Horario inválido: rechazado');
select is((select count(*)::int from working_hours where staff_id = 'ab000000-0000-4000-8000-000000000011'), 7, 'Y sigue el anterior');

select set_config('request.jwt.claims', '{"sub":"ab000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
select throws_ok($$select pg_temp.save('[]')$$, 'PT403', 'forbidden', 'Un barbero no cambia el horario semanal');
select throws_ok($$select admin_save_weekly_hours('ab000000-0000-4000-8000-0000000000ff', '[]')$$, 'PT404', 'staff_not_found', 'Barbero inexistente');
reset role;
select ok(not has_function_privilege('anon', 'public.admin_save_weekly_hours(uuid, jsonb)', 'execute'), 'anon no cambia el horario');

select * from finish();
rollback;
