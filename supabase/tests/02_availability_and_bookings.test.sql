-- =============================================================================
-- Pruebas: disponibilidad, solapes, bloqueos, excepciones, margen y cancelación
-- Ejecutar con: npm run db:test
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(47);

-- -----------------------------------------------------------------------------
-- Datos de prueba
-- -----------------------------------------------------------------------------
insert into barbershops (id, slug, name) values
  ('a0000000-0000-4000-8000-000000000001', 'test-shop', 'Test Shop');

insert into staff (id, barbershop_id, display_name, sort_order) values
  ('a0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000001', 'Barbero Uno', 1),
  ('a0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000001', 'Barbero Dos', 2);

insert into services (id, barbershop_id, name, price, duration_min) values
  ('a0000000-0000-4000-8000-000000000021', 'a0000000-0000-4000-8000-000000000001', 'Corte 30', 25000, 30),
  ('a0000000-0000-4000-8000-000000000022', 'a0000000-0000-4000-8000-000000000001', 'Corte 60', 40000, 60);

insert into staff_services (barbershop_id, staff_id, service_id)
select 'a0000000-0000-4000-8000-000000000001', st, sv
from unnest(array['a0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000012']::uuid[]) st,
     unnest(array['a0000000-0000-4000-8000-000000000021', 'a0000000-0000-4000-8000-000000000022']::uuid[]) sv;

-- Lunes a sábado 09-13 y 14-19 para ambos barberos
insert into working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
select 'a0000000-0000-4000-8000-000000000001', st, d, t.s, t.e
from unnest(array['a0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000012']::uuid[]) st,
     generate_series(1, 6) d,
     (values (time '09:00', time '13:00'), (time '14:00', time '19:00')) t(s, e);

-- Próximo lunes (siempre en el futuro y dentro de la ventana de 30 días)
create temp table ctx as
select (current_date + (8 - extract(isodow from current_date)::int)) as monday;

create temp table bk (name text primary key, r jsonb);
grant all on ctx, bk to public;

create function pg_temp.ts(p_day int, p_time time) returns timestamptz
language sql stable as $$
  select ((select monday from ctx) + p_day + p_time) at time zone 'America/Bogota';
$$;

create function pg_temp.slots(p_service uuid, p_day int, p_staff uuid) returns setof timestamptz
language sql stable as $$
  select starts_at from public.get_available_slots('test-shop', p_service, (select monday from ctx) + p_day, p_staff);
$$;

create function pg_temp.book(p_service uuid, p_day int, p_time time, p_staff uuid, p_phone text default null)
returns jsonb language sql volatile as $$
  select public.create_public_booking(
    'test-shop', p_service, pg_temp.ts(p_day, p_time), 'Cliente Prueba',
    coalesce(p_phone, '+57300' || (floor(random() * 8999999) + 1000000)::int::text),
    null, null, p_staff);
$$;

-- -----------------------------------------------------------------------------
-- 1. Cálculo base de disponibilidad
-- -----------------------------------------------------------------------------
select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011')),
  34, 'Servicio de 30 min: 15 horas en la mañana + 19 en la tarde (cada 15 min)');

select is(
  (select min(s) from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011') s),
  pg_temp.ts(0, '09:00'), 'La primera hora es la apertura (09:00 Bogotá)');

select is(
  (select max(s) from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011') s),
  pg_temp.ts(0, '18:30'), 'La última hora de 30 min es 18:30 (termina justo al cierre)');

select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011') s
   where (s at time zone 'America/Bogota')::time > '12:30' and (s at time zone 'America/Bogota')::time < '14:00'),
  0, 'No hay horas que invadan el descanso de 13:00 a 14:00');

select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000022', 0, 'a0000000-0000-4000-8000-000000000011')),
  30, 'Servicio de 60 min: 13 horas en la mañana (hasta 12:00) + 17 en la tarde (hasta 18:00)');

select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000021', -1, 'a0000000-0000-4000-8000-000000000011')),
  0, 'Domingo sin horario: sin disponibilidad');

-- -----------------------------------------------------------------------------
-- 2. Una reserva ocupa su duración completa
-- -----------------------------------------------------------------------------
insert into bk select 'b1', pg_temp.book('a0000000-0000-4000-8000-000000000021', 0, '10:00', 'a0000000-0000-4000-8000-000000000011');

select isnt((select r ->> 'code' from bk where name = 'b1'), null, 'La reserva pública se guarda y devuelve un código');

select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011')),
  31, 'Tras reservar 10:00-10:30 desaparecen 3 horas (09:45, 10:00, 10:15)');

select ok(
  not exists (select 1 from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011') s
              where s in (pg_temp.ts(0, '09:45'), pg_temp.ts(0, '10:00'), pg_temp.ts(0, '10:15'))),
  '09:45, 10:00 y 10:15 ya no están disponibles');

select ok(
  pg_temp.ts(0, '10:30') in (select pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011')),
  '10:30 sigue disponible (la reserva termina justo a las 10:30)');

select ok(
  pg_temp.ts(0, '09:00') in (select pg_temp.slots('a0000000-0000-4000-8000-000000000022', 0, 'a0000000-0000-4000-8000-000000000011'))
  and pg_temp.ts(0, '09:30') not in (select pg_temp.slots('a0000000-0000-4000-8000-000000000022', 0, 'a0000000-0000-4000-8000-000000000011')),
  'Un servicio de 60 min puede empezar a las 09:00 pero no a las 09:30 (chocaría a las 10:00)');

-- -----------------------------------------------------------------------------
-- 3. Rechazo de reservas inválidas o duplicadas
-- -----------------------------------------------------------------------------
select throws_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000021', 0, '10:00', 'a0000000-0000-4000-8000-000000000011')$$,
  'PT409', 'slot_unavailable', 'Misma hora y mismo barbero: rechazada');

select throws_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000022', 0, '09:30', 'a0000000-0000-4000-8000-000000000011')$$,
  'PT409', 'slot_unavailable', 'Servicio de 60 min que se cruza con otra cita: rechazado');

select throws_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000021', 0, '10:37', 'a0000000-0000-4000-8000-000000000011')$$,
  'PT409', 'slot_unavailable', 'Hora fuera de la cuadrícula (10:37): rechazada');

select throws_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000021', 0, '13:15', 'a0000000-0000-4000-8000-000000000011')$$,
  'PT409', 'slot_unavailable', 'Hora en el descanso: rechazada');

select throws_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000021', 0, '19:00', 'a0000000-0000-4000-8000-000000000011')$$,
  'PT409', 'slot_unavailable', 'Hora después del cierre: rechazada');

select lives_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000021', 0, '10:00', 'a0000000-0000-4000-8000-000000000012')$$,
  'Misma hora con OTRO barbero: permitida (preparado para varios barberos)');

insert into bk select 'any1', pg_temp.book('a0000000-0000-4000-8000-000000000021', 0, '11:00', null);
select is((select r ->> 'staff_id' from bk where name = 'any1'), 'a0000000-0000-4000-8000-000000000011',
  '"Cualquier barbero": asigna el primero libre');

insert into bk select 'any2', pg_temp.book('a0000000-0000-4000-8000-000000000021', 0, '11:00', null);
select is((select r ->> 'staff_id' from bk where name = 'any2'), 'a0000000-0000-4000-8000-000000000012',
  '"Cualquier barbero": si el primero está ocupado asigna el siguiente');

select throws_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000021', 0, '11:00', null)$$,
  'PT409', 'slot_unavailable', '"Cualquier barbero" sin nadie libre: rechazada');

select throws_ok(
  $$insert into bookings (barbershop_id, code, staff_id, service_id, customer_id, starts_at, ends_at, blocked_until, service_name, price, duration_min)
    select 'a0000000-0000-4000-8000-000000000001', 'TEST-0001', 'a0000000-0000-4000-8000-000000000011',
           'a0000000-0000-4000-8000-000000000021',
           (select id from customers where barbershop_id = 'a0000000-0000-4000-8000-000000000001' limit 1),
           pg_temp.ts(0, '10:15'), pg_temp.ts(0, '10:45'), pg_temp.ts(0, '10:45'), 'x', 0, 30$$,
  '23P01', null, 'La restricción EXCLUDE de Postgres bloquea un solape aunque se salten las funciones');

-- -----------------------------------------------------------------------------
-- 4. Cancelar libera el horario
-- -----------------------------------------------------------------------------
select lives_ok(
  $$select public.cancel_booking_by_token((select r ->> 'cancel_token' from bk where name = 'b1'))$$,
  'El cliente cancela con su enlace privado');

select ok(
  pg_temp.ts(0, '10:00') in (select pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011')),
  'Tras cancelar, 10:00 vuelve a estar disponible');

select lives_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000021', 0, '10:00', 'a0000000-0000-4000-8000-000000000011')$$,
  'Otro cliente puede reservar el horario liberado');

-- -----------------------------------------------------------------------------
-- 5. Bloqueos puntuales ("cita médica")
-- -----------------------------------------------------------------------------
insert into time_blocks (barbershop_id, staff_id, starts_at, ends_at, reason)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000011',
        pg_temp.ts(0, '15:00'), pg_temp.ts(0, '17:00'), 'Cita médica');

select ok(
  pg_temp.ts(0, '14:30') in (select pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011'))
  and pg_temp.ts(0, '14:45') not in (select pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011'))
  and pg_temp.ts(0, '16:30') not in (select pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011'))
  and pg_temp.ts(0, '17:00') in (select pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000011')),
  'Bloqueo de 15:00 a 17:00: 14:30 sí, 14:45 y 16:30 no, 17:00 sí');

insert into time_blocks (barbershop_id, staff_id, starts_at, ends_at, reason)
values ('a0000000-0000-4000-8000-000000000001', null, pg_temp.ts(0, '18:00'), pg_temp.ts(0, '19:00'), 'Cierre temprano');

select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 0, 'a0000000-0000-4000-8000-000000000012') s
   where s >= pg_temp.ts(0, '18:00')),
  0, 'Un bloqueo de toda la barbería afecta a todos los barberos');

-- -----------------------------------------------------------------------------
-- 6. Excepciones por fecha
-- -----------------------------------------------------------------------------
insert into schedule_overrides (barbershop_id, staff_id, date, is_closed, start_time, end_time)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000011',
        (select monday + 1 from ctx), false, '10:00', '12:00');

select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 1, 'a0000000-0000-4000-8000-000000000011')),
  7, 'Horario especial del barbero (10-12) reemplaza el semanal');

select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 1, 'a0000000-0000-4000-8000-000000000012')),
  34, 'El horario especial de un barbero no afecta a los demás');

insert into schedule_overrides (barbershop_id, staff_id, date, is_closed)
values ('a0000000-0000-4000-8000-000000000001', null, (select monday + 2 from ctx), true);

select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 2, null)),
  0, 'Festivo (barbería cerrada): ningún barbero disponible');

insert into schedule_overrides (barbershop_id, staff_id, date, is_closed, start_time, end_time)
values ('a0000000-0000-4000-8000-000000000001', null, (select monday + 3 from ctx), false, '09:00', '12:00');

select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 3, 'a0000000-0000-4000-8000-000000000011')),
  11, 'Horario especial de toda la barbería (9-12) se aplica a cada barbero');

-- -----------------------------------------------------------------------------
-- 7. Margen entre citas (buffer)
-- -----------------------------------------------------------------------------
update barbershops set buffer_min = 15 where id = 'a0000000-0000-4000-8000-000000000001';
select pg_temp.book('a0000000-0000-4000-8000-000000000021', 4, '10:00', 'a0000000-0000-4000-8000-000000000011');

select ok(
  pg_temp.ts(4, '10:30') not in (select pg_temp.slots('a0000000-0000-4000-8000-000000000021', 4, 'a0000000-0000-4000-8000-000000000011'))
  and pg_temp.ts(4, '10:45') in (select pg_temp.slots('a0000000-0000-4000-8000-000000000021', 4, 'a0000000-0000-4000-8000-000000000011')),
  'Con 15 min de margen, la siguiente hora libre tras 10:00-10:30 es 10:45');

select ok(
  pg_temp.ts(4, '09:30') not in (select pg_temp.slots('a0000000-0000-4000-8000-000000000021', 4, 'a0000000-0000-4000-8000-000000000011'))
  and pg_temp.ts(4, '09:15') in (select pg_temp.slots('a0000000-0000-4000-8000-000000000021', 4, 'a0000000-0000-4000-8000-000000000011')),
  'El margen de una cita nueva tampoco puede pisar la siguiente (09:30 no, 09:15 sí)');

update barbershops set buffer_min = 0 where id = 'a0000000-0000-4000-8000-000000000001';

-- -----------------------------------------------------------------------------
-- 8. Reglas de negocio
-- -----------------------------------------------------------------------------
select throws_ok(
  $$select public.create_public_booking('test-shop', 'a0000000-0000-4000-8000-000000000021',
      now() + interval '10 minutes', 'Cliente', '+573001112233')$$,
  'PT400', 'too_soon', 'No se puede reservar con menos antelación que la mínima');

select throws_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000021', 60, '10:00', null)$$,
  'PT400', 'outside_booking_window', 'No se puede reservar más allá de la ventana permitida');

select is(
  (select count(*)::int from pg_temp.slots('a0000000-0000-4000-8000-000000000021', 60, null)),
  0, 'Fuera de la ventana no se muestran horas');

select pg_temp.book('a0000000-0000-4000-8000-000000000021', 5, '09:00', null, '+573000000003');
select pg_temp.book('a0000000-0000-4000-8000-000000000021', 5, '09:30', null, '+573000000003');
select pg_temp.book('a0000000-0000-4000-8000-000000000021', 5, '10:00', null, '+573000000003');

select throws_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000021', 5, '10:30', null, '+573000000003')$$,
  'PT429', 'too_many_active_bookings', 'Máximo de reservas activas por teléfono');

select is(
  (select count(*)::int from customers where phone_e164 = '+573000000003'),
  1, 'El mismo teléfono no duplica clientes');

select throws_ok(
  $$select pg_temp.book('a0000000-0000-4000-8000-000000000021', 5, '14:00', null, '3001234567')$$,
  'PT400', 'invalid_phone', 'Teléfono sin formato E.164: rechazado');

select throws_ok(
  $$select public.create_public_booking('test-shop', 'a0000000-0000-4000-8000-000000000021',
      pg_temp.ts(5, '14:00'), 'A', '+573001112244')$$,
  'PT400', 'invalid_customer_name', 'Nombre inválido: rechazado');

-- -----------------------------------------------------------------------------
-- 9. Política de cancelación
-- -----------------------------------------------------------------------------
select throws_ok(
  $$select public.cancel_booking_by_token((select r ->> 'cancel_token' from bk where name = 'b1'))$$,
  'PT409', 'booking_already_cancelled', 'No se puede cancelar dos veces');

update bookings set status = 'completed', completed_at = now()
where code = (select r ->> 'code' from bk where name = 'any1');

select throws_ok(
  $$select public.cancel_booking_by_token((select r ->> 'cancel_token' from bk where name = 'any1'))$$,
  'PT409', 'booking_completed', 'Una reserva completada no se puede cancelar');

-- Reserva que empieza en 90 min con política de 120 min de antelación para cancelar.
insert into bookings (barbershop_id, code, staff_id, service_id, customer_id, starts_at, ends_at, blocked_until,
                      service_name, price, duration_min, cancel_token_hash, status, confirmed_at)
select 'a0000000-0000-4000-8000-000000000001', 'SOON-0001', 'a0000000-0000-4000-8000-000000000012',
       'a0000000-0000-4000-8000-000000000021',
       (select id from customers where phone_e164 = '+573000000003'),
       date_trunc('minute', now()) + interval '91 minutes', date_trunc('minute', now()) + interval '121 minutes',
       date_trunc('minute', now()) + interval '121 minutes', 'Corte 30', 25000, 30,
       private.hash_token('token-de-prueba-reserva-cercana-0123456789abcdef'), 'confirmed', now();

select throws_ok(
  $$select public.cancel_booking_by_token('token-de-prueba-reserva-cercana-0123456789abcdef')$$,
  'PT409', 'cancellation_window_closed', 'Fuera del plazo de cancelación: rechazada');

select is(
  (public.get_booking_by_token('token-de-prueba-reserva-cercana-0123456789abcdef') ->> 'can_cancel')::boolean,
  false, 'La página "Mi cita" informa que ya no se puede cancelar');

select is(public.get_booking_by_token('token-inexistente-0000000000000000000000000000'), null,
  'Un token desconocido no revela nada');

select throws_ok(
  $$select public.cancel_booking_by_token('token-inexistente-0000000000000000000000000000')$$,
  'PT404', 'booking_not_found', 'Cancelar con un token desconocido falla');

-- -----------------------------------------------------------------------------
-- 10. El rol público (anon) puede consultar y reservar por la API
-- -----------------------------------------------------------------------------
-- Ticket firmado con un secreto propio de la prueba (se revierte al final).
delete from vault.secrets where name = 'booking_ticket_secret';
select vault.create_secret(repeat('a', 64), 'booking_ticket_secret');
create function pg_temp.ticket() returns text language sql volatile as $$
  with p as (select 'v1.test-shop.' || floor(extract(epoch from now()))::bigint || '.' ||
                    encode(gen_random_bytes(16), 'hex') || '.' || repeat('0', 64) as body)
  select body || '.' || encode(hmac(body, repeat('a', 64), 'sha256'), 'hex') from p;
$$;

set local role anon;

select is(
  (select count(*)::int from public.get_available_slots('test-shop', 'a0000000-0000-4000-8000-000000000021',
     (select monday + 5 from ctx), null)
   where starts_at >= pg_temp.ts(5, '14:00') and array_length(staff_ids, 1) = 2),
  19, 'anon consulta disponibilidad: 19 horas en la tarde del sábado, cada una con los 2 barberos libres');

select lives_ok(
  $$select public.create_booking_with_ticket(pg_temp.ticket(), public.get_privacy_notice() ->> 'version', 'test-shop', 'a0000000-0000-4000-8000-000000000021',
      pg_temp.ts(5, '14:00'), 'Cliente Anónimo', '+573005556677')$$,
  'anon crea una reserva válida (con ticket)');

reset role;

select * from finish();
rollback;
