-- =============================================================================
-- Pruebas: citas pasadas, bloqueos y días especiales (las carreras reales están
-- en tests/integration/schedule-races.test.ts)
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(27);

insert into auth.users (id, email) values
  ('a8000000-0000-4000-8000-0000000000a1', 'owner-h@test.local'),
  ('a8000000-0000-4000-8000-0000000000a2', 'staff-h@test.local'),
  ('a8000000-0000-4000-8000-0000000000b1', 'owner-h2@test.local');
insert into barbershops (id, slug, name) values
  ('a8000000-0000-4000-8000-000000000001', 'agenda-uno', 'Uno'),
  ('a8000000-0000-4000-8000-000000000002', 'agenda-dos', 'Dos');
insert into barbershop_members (barbershop_id, user_id, role) values
  ('a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-0000000000a1', 'owner'),
  ('a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-0000000000a2', 'staff'),
  ('a8000000-0000-4000-8000-000000000002', 'a8000000-0000-4000-8000-0000000000b1', 'owner');
insert into staff (id, barbershop_id, display_name) values
  ('a8000000-0000-4000-8000-000000000011', 'a8000000-0000-4000-8000-000000000001', 'Barbero'),
  ('a8000000-0000-4000-8000-000000000012', 'a8000000-0000-4000-8000-000000000002', 'Ajeno');
insert into services (id, barbershop_id, name, price, duration_min) values
  ('a8000000-0000-4000-8000-000000000021', 'a8000000-0000-4000-8000-000000000001', 'Corte', 25000, 30),
  ('a8000000-0000-4000-8000-000000000022', 'a8000000-0000-4000-8000-000000000001', 'Corte y barba', 40000, 60);
insert into staff_services (barbershop_id, staff_id, service_id)
select barbershop_id, 'a8000000-0000-4000-8000-000000000011', id from services where barbershop_id = 'a8000000-0000-4000-8000-000000000001';
insert into working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
select 'a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000011', d, '09:00', '19:00'
from generate_series(0, 6) d;

create function pg_temp.day(p_days int) returns date language sql as $$select (now() at time zone 'America/Bogota')::date + p_days$$;
create function pg_temp.at(p_days int, p_hour text) returns timestamptz language sql as
  $$select (pg_temp.day(p_days) + p_hour::time) at time zone 'America/Bogota'$$;
create function pg_temp.book(p_days int, p_hour text) returns uuid language sql as
  $$select (admin_create_booking('a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000021',
    pg_temp.at(p_days, p_hour), 'Cliente Prueba', '+573008000001') ->> 'id')::uuid$$;

select set_config('request.jwt.claims', '{"sub":"a8000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

-- Citas pasadas
create temp table ids (k text, id uuid);
insert into ids values ('pasada', pg_temp.book(-7, '10:00')), ('futura', pg_temp.book(5, '10:00'));
select is((select starts_at from bookings b join ids using (id) where k = 'pasada'), pg_temp.at(-7, '10:00'),
  'Se puede registrar una cita manual en el pasado');
select throws_ok(format('select admin_reschedule_booking(%L, pg_temp.at(-1, %L))', id, '10:00'), 'PT400', 'starts_in_past',
  'No se puede reprogramar a un día pasado') from ids where k = 'futura';
select throws_ok(format('select admin_reschedule_booking(%L, now() - interval %L)', id, '1 minute'), 'PT400', 'starts_in_past',
  'Ni a una hora que ya pasó hoy') from ids where k = 'futura';
select throws_ok(format('select admin_reschedule_booking(%L, pg_temp.at(-1, %L), null, null, true)', id, '10:00'), 'PT400', 'starts_in_past',
  'Tampoco con "Fuera del horario"') from ids where k = 'futura';
select throws_ok(format('select admin_reschedule_booking(%L, null)', id), 'PT400', 'invalid_start',
  'Sin hora: rechazada') from ids where k = 'futura';
select is((select starts_at from bookings b join ids using (id) where k = 'futura'), pg_temp.at(5, '10:00'),
  'Los rechazos no movieron la cita');
select lives_ok(format('select admin_reschedule_booking(%L, pg_temp.at(-7, %L), null, %L)', id, '10:00', 'a8000000-0000-4000-8000-000000000022'),
  'Cambiar solo el servicio de una cita ya empezada sigue permitido') from ids where k = 'pasada';
select lives_ok(format('select admin_reschedule_booking(%L, pg_temp.at(6, %L))', id, '10:00'),
  'Mover una cita pasada sin cerrar al futuro sigue permitido') from ids where k = 'pasada';

-- Bloqueos
select is((admin_create_time_block('a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000011',
  pg_temp.at(5, '09:00'), pg_temp.at(5, '12:00'), 'Cita médica') ->> 'overlapping')::int, 1, 'El bloqueo informa la cita que ya existía');
select is((select status::text from bookings b join ids using (id) where k = 'futura'), 'confirmed', 'Y no la cancela');
select is((admin_create_time_block('a8000000-0000-4000-8000-000000000001', null,
  pg_temp.at(5, '14:00'), pg_temp.at(5, '15:00'), null) ->> 'overlapping')::int, 0, 'Bloqueo de toda la barbería sin citas');
select throws_ok($$select admin_create_time_block('a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000012',
  now(), now() + interval '1 hour', null)$$, 'PT404', 'staff_not_found', 'No se bloquea al barbero de otra barbería');
select throws_ok($$select admin_create_time_block('a8000000-0000-4000-8000-000000000001', null,
  now() + interval '1 hour', now(), null)$$, '23514', null, 'Rango invertido: rechazado');
select throws_ok($$select admin_create_time_block('a8000000-0000-4000-8000-000000000002', null,
  now(), now() + interval '1 hour', null)$$, 'PT403', 'forbidden', 'No se bloquea la agenda de otra barbería');

-- Días especiales
create function pg_temp.special(p_days int) returns text language sql as
  $$select string_agg(is_closed || ':' || coalesce(left(start_time::text, 5), '-') || ':' || coalesce(reason, ''), ',')
    from schedule_overrides where date = pg_temp.day(p_days) and staff_id is null$$;
select is(admin_set_schedule_override('a8000000-0000-4000-8000-000000000001', pg_temp.day(5), true, null, null, 'Festivo'), 1,
  'Cerrar un día informa las citas afectadas');
select is(pg_temp.special(5), 'true:-:Festivo', 'Queda cerrado');
select throws_ok($$select admin_set_schedule_override('a8000000-0000-4000-8000-000000000001', pg_temp.day(5), false, '12:00', '10:00', 'Mal')$$,
  'PT400', 'invalid_hours', 'Horario inválido: rechazado');
select is(pg_temp.special(5), 'true:-:Festivo', 'Si falla el reemplazo, el festivo anterior sigue intacto');
select is(admin_set_schedule_override('a8000000-0000-4000-8000-000000000001', pg_temp.day(5), false, '10:00', '11:00', 'Corto'), 0,
  'Horario especial que sí incluye la cita: 0 afectadas');
select is(pg_temp.special(5), 'false:10:00:Corto', 'El nuevo reemplaza al anterior: una sola fila');
select is(admin_set_schedule_override('a8000000-0000-4000-8000-000000000001', pg_temp.day(5), false, '10:15', '12:00', 'Tarde'), 1,
  'Una cita que queda parcialmente fuera cuenta como afectada');
select throws_ok($$select admin_set_schedule_override('a8000000-0000-4000-8000-000000000002', pg_temp.day(5), true, null, null, null)$$,
  'PT403', 'forbidden', 'No se cambia otra barbería');

select set_config('request.jwt.claims', '{"sub":"a8000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
select throws_ok($$select admin_set_schedule_override('a8000000-0000-4000-8000-000000000001', pg_temp.day(5), true, null, null, null)$$,
  'PT403', 'forbidden', 'Un barbero no cambia los días especiales');
select lives_ok($$select admin_create_time_block('a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000011',
  pg_temp.at(8, '09:00'), pg_temp.at(8, '10:00'), null)$$, 'Un barbero sí puede bloquear');
reset role;

select ok(not has_function_privilege('anon', 'public.admin_create_time_block(uuid, uuid, timestamptz, timestamptz, text)', 'execute'),
  'anon no crea bloqueos');
select ok(not has_function_privilege('anon', 'public.admin_set_schedule_override(uuid, date, boolean, time, time, text)', 'execute'),
  'anon no cambia días especiales');
select ok(not has_function_privilege('authenticated', 'private.lock_shop_schedules(uuid)', 'execute'),
  'El candado no se puede tomar desde fuera');

select * from finish();
rollback;
