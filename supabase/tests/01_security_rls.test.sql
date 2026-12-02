-- =============================================================================
-- Pruebas de seguridad: RLS, permisos y aislamiento entre barberías
-- Ejecutar con: npm run db:test
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(35);

-- -----------------------------------------------------------------------------
-- Estructura de seguridad
-- -----------------------------------------------------------------------------
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'Todas las tablas del esquema public tienen RLS activado');

select is(
  (select count(*)::int from information_schema.role_table_grants
   where grantee = 'anon' and table_schema = 'public'),
  0, 'El rol público (anon) no tiene ningún permiso directo sobre tablas');

select ok(
  exists (select 1 from pg_constraint where conname = 'bookings_no_overlap' and contype = 'x'),
  'Existe la restricción EXCLUDE anti-solape en bookings');

select ok(
  not has_function_privilege('anon', 'public.admin_create_booking(uuid, uuid, timestamptz, text, text, text, uuid, text, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.admin_update_booking_status(uuid, public.booking_status, text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_reschedule_booking(uuid, timestamptz, uuid, uuid, boolean)', 'execute'),
  'anon no puede ejecutar funciones del panel');

select ok(
  has_function_privilege('anon', 'public.create_booking_with_ticket(text, text, text, uuid, timestamptz, text, text, text, text, uuid)', 'execute')
  and has_function_privilege('anon', 'public.get_available_slots(text, uuid, date, uuid)', 'execute')
  and has_function_privilege('anon', 'public.cancel_booking_by_token(text, text)', 'execute'),
  'anon sí puede consultar disponibilidad, reservar con ticket y cancelar con token');

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  0, 'Toda función SECURITY DEFINER fija su search_path');

-- -----------------------------------------------------------------------------
-- Datos: dos barberías independientes
-- -----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('b0000000-0000-4000-8000-0000000000a1', 'owner-a@test.local'),
  ('b0000000-0000-4000-8000-0000000000b1', 'owner-b@test.local'),
  ('b0000000-0000-4000-8000-0000000000a2', 'staff-a@test.local'),
  ('b0000000-0000-4000-8000-0000000000c1', 'nadie@test.local');

insert into barbershops (id, slug, name) values
  ('b0000000-0000-4000-8000-00000000000a', 'shop-a', 'Shop A'),
  ('b0000000-0000-4000-8000-00000000000b', 'shop-b', 'Shop B');

insert into barbershop_members (barbershop_id, user_id, role) values
  ('b0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-0000000000a1', 'owner'),
  ('b0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-0000000000b1', 'owner'),
  ('b0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-0000000000a2', 'staff');

insert into staff (id, barbershop_id, display_name) values
  ('b0000000-0000-4000-8000-0000000005aa', 'b0000000-0000-4000-8000-00000000000a', 'Barbero A'),
  ('b0000000-0000-4000-8000-0000000005bb', 'b0000000-0000-4000-8000-00000000000b', 'Barbero B');

insert into services (id, barbershop_id, name, price, duration_min) values
  ('b0000000-0000-4000-8000-0000000003aa', 'b0000000-0000-4000-8000-00000000000a', 'Corte A', 20000, 30),
  ('b0000000-0000-4000-8000-0000000003bb', 'b0000000-0000-4000-8000-00000000000b', 'Corte B', 30000, 30);

insert into staff_services (barbershop_id, staff_id, service_id) values
  ('b0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-0000000005aa', 'b0000000-0000-4000-8000-0000000003aa'),
  ('b0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-0000000005bb', 'b0000000-0000-4000-8000-0000000003bb');

insert into customers (id, barbershop_id, full_name, phone_e164) values
  ('b0000000-0000-4000-8000-0000000004aa', 'b0000000-0000-4000-8000-00000000000a', 'Cliente A', '+573001000001'),
  ('b0000000-0000-4000-8000-0000000004bb', 'b0000000-0000-4000-8000-00000000000b', 'Cliente B', '+573001000002');

insert into bookings (id, barbershop_id, code, staff_id, service_id, customer_id, starts_at, ends_at, blocked_until,
                      service_name, price, duration_min, status) values
  ('b0000000-0000-4000-8000-0000000006aa', 'b0000000-0000-4000-8000-00000000000a', 'SHOP-AAAA',
   'b0000000-0000-4000-8000-0000000005aa', 'b0000000-0000-4000-8000-0000000003aa', 'b0000000-0000-4000-8000-0000000004aa',
   date_trunc('hour', now()) + interval '2 days', date_trunc('hour', now()) + interval '2 days 30 minutes',
   date_trunc('hour', now()) + interval '2 days 30 minutes', 'Corte A', 20000, 30, 'confirmed'),
  ('b0000000-0000-4000-8000-0000000006bb', 'b0000000-0000-4000-8000-00000000000b', 'SHOP-BBBB',
   'b0000000-0000-4000-8000-0000000005bb', 'b0000000-0000-4000-8000-0000000003bb', 'b0000000-0000-4000-8000-0000000004bb',
   date_trunc('hour', now()) + interval '2 days', date_trunc('hour', now()) + interval '2 days 30 minutes',
   date_trunc('hour', now()) + interval '2 days 30 minutes', 'Corte B', 30000, 30, 'confirmed');

insert into notifications (barbershop_id, type, title) values
  ('b0000000-0000-4000-8000-00000000000a', 'test', 'Aviso A'),
  ('b0000000-0000-4000-8000-00000000000b', 'test', 'Aviso B');

-- La integridad multi-tenant también se garantiza con claves foráneas compuestas.
select throws_ok(
  $$insert into bookings (barbershop_id, code, staff_id, service_id, customer_id, starts_at, ends_at, blocked_until,
                          service_name, price, duration_min)
    values ('b0000000-0000-4000-8000-00000000000a', 'MIX-0001',
            'b0000000-0000-4000-8000-0000000005aa', 'b0000000-0000-4000-8000-0000000003bb',
            'b0000000-0000-4000-8000-0000000004aa', now() + interval '5 days', now() + interval '5 days 30 minutes',
            now() + interval '5 days 30 minutes', 'x', 0, 30)$$,
  '23503', null, 'Una reserva de A no puede usar un servicio de B (FK compuesta)');

create function pg_temp.login(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- -----------------------------------------------------------------------------
-- Dueño de la barbería A
-- -----------------------------------------------------------------------------
select pg_temp.login('b0000000-0000-4000-8000-0000000000a1');
set local role authenticated;

select results_eq('select id from barbershops', $$values ('b0000000-0000-4000-8000-00000000000a'::uuid)$$,
  'A solo ve su propia barbería');
select results_eq('select code from bookings', $$values ('SHOP-AAAA')$$, 'A solo ve sus reservas');
select results_eq('select full_name from customers', $$values ('Cliente A')$$, 'A solo ve sus clientes');
select results_eq('select title from notifications', $$values ('Aviso A')$$, 'A solo ve sus notificaciones');
select is((select count(*)::int from services where barbershop_id = 'b0000000-0000-4000-8000-00000000000b'), 0,
  'A no ve servicios de B ni filtrando por su id');

update services set price = 1 where id = 'b0000000-0000-4000-8000-0000000003bb';
update barbershops set name = 'Hackeada' where id = 'b0000000-0000-4000-8000-00000000000b';
update customers set full_name = 'Hackeado' where id = 'b0000000-0000-4000-8000-0000000004bb';

select throws_ok(
  $$insert into services (barbershop_id, name, price, duration_min)
    values ('b0000000-0000-4000-8000-00000000000b', 'Intruso', 1, 30)$$,
  '42501', null, 'A no puede crear servicios en B');

select throws_ok(
  $$insert into time_blocks (barbershop_id, starts_at, ends_at)
    values ('b0000000-0000-4000-8000-00000000000b', now(), now() + interval '1 hour')$$,
  '42501', null, 'A no puede bloquear la agenda de B');

select throws_ok(
  $$insert into bookings (barbershop_id, code, staff_id, service_id, customer_id, starts_at, ends_at, blocked_until,
                          service_name, price, duration_min)
    values ('b0000000-0000-4000-8000-00000000000a', 'DIRECT-01', 'b0000000-0000-4000-8000-0000000005aa',
            'b0000000-0000-4000-8000-0000000003aa', 'b0000000-0000-4000-8000-0000000004aa',
            now() + interval '3 days', now() + interval '3 days 30 minutes', now() + interval '3 days 30 minutes', 'x', 0, 30)$$,
  '42501', null, 'Ni siquiera en su barbería puede insertar reservas sin pasar por las funciones validadas');

select throws_ok(
  $$update bookings set status = 'completed' where id = 'b0000000-0000-4000-8000-0000000006aa'$$,
  '42501', null, 'El estado de una reserva solo cambia mediante la función con transiciones válidas');

select throws_ok(
  $$update barbershops set slug = 'otro-slug' where id = 'b0000000-0000-4000-8000-00000000000a'$$,
  '42501', null, 'El administrador no puede cambiar el slug/plan (columnas protegidas)');

select throws_ok($$select * from notification_outbox$$, '42501', null, 'La cola de mensajes no es accesible');

select throws_ok(
  $$select public.admin_update_booking_status('b0000000-0000-4000-8000-0000000006bb', 'cancelled')$$,
  'PT403', 'forbidden', 'A no puede cancelar reservas de B por RPC');

select throws_ok(
  $$select public.admin_create_booking('b0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-0000000003bb',
      now() + interval '3 days', 'Intruso', '+573009999999', null, null, null, true)$$,
  'PT403', 'forbidden', 'A no puede crear reservas en B por RPC');

select throws_ok(
  $$select public.admin_reschedule_booking('b0000000-0000-4000-8000-0000000006bb', now() + interval '4 days', null, null, true)$$,
  'PT403', 'forbidden', 'A no puede reprogramar reservas de B');

select lives_ok(
  $$select public.admin_create_booking('b0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-0000000003aa',
      date_trunc('hour', now()) + interval '3 days', 'Cliente Manual', '+573002223344', null, null, 'Llamó por teléfono', true)$$,
  'A sí puede crear una reserva manual en su barbería');

select throws_ok(
  $$select public.admin_update_booking_status('b0000000-0000-4000-8000-0000000006aa', 'completed')$$,
  'PT409', 'booking_not_started', 'No se puede marcar como completada una cita que aún no empieza');

select lives_ok(
  $$select public.admin_update_booking_status('b0000000-0000-4000-8000-0000000006aa', 'cancelled', 'Cliente avisó')$$,
  'A cancela su propia reserva desde el panel');

select throws_ok(
  $$select public.admin_update_booking_status('b0000000-0000-4000-8000-0000000006aa', 'confirmed')$$,
  'PT409', 'invalid_status_transition', 'Una reserva cancelada no se puede reactivar');

reset role;

select is((select price from services where id = 'b0000000-0000-4000-8000-0000000003bb'), 30000.00::numeric(12,2),
  'El intento de A de cambiar el precio de B no tuvo efecto');
select is((select name from barbershops where id = 'b0000000-0000-4000-8000-00000000000b'), 'Shop B',
  'El intento de A de renombrar B no tuvo efecto');
select is((select full_name from customers where id = 'b0000000-0000-4000-8000-0000000004bb'), 'Cliente B',
  'El intento de A de modificar clientes de B no tuvo efecto');
select is((select count(*)::int from booking_events where booking_id = 'b0000000-0000-4000-8000-0000000006aa'), 1,
  'El cambio de estado quedó registrado en el historial');

-- -----------------------------------------------------------------------------
-- Barbero (rol staff) de A: opera la agenda pero no la configuración
-- -----------------------------------------------------------------------------
select pg_temp.login('b0000000-0000-4000-8000-0000000000a2');
set local role authenticated;

select throws_ok(
  $$insert into services (barbershop_id, name, price, duration_min)
    values ('b0000000-0000-4000-8000-00000000000a', 'Nuevo', 1, 30)$$,
  '42501', null, 'Un barbero (staff) no puede crear servicios');

select lives_ok(
  $$insert into time_blocks (barbershop_id, staff_id, starts_at, ends_at, reason)
    values ('b0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-0000000005aa',
            now() + interval '6 days', now() + interval '6 days 2 hours', 'Cita médica')$$,
  'Un barbero sí puede bloquear su agenda');

reset role;

-- -----------------------------------------------------------------------------
-- Usuario autenticado sin barbería
-- -----------------------------------------------------------------------------
select pg_temp.login('b0000000-0000-4000-8000-0000000000c1');
set local role authenticated;

select is((select count(*)::int from bookings) + (select count(*)::int from customers)
          + (select count(*)::int from barbershops), 0,
  'Un usuario sin barbería no ve absolutamente nada');

reset role;

-- -----------------------------------------------------------------------------
-- Público (anon)
-- -----------------------------------------------------------------------------
set local role anon;

select throws_ok($$select * from bookings$$, '42501', null, 'anon no puede leer reservas');
select throws_ok($$select * from customers$$, '42501', null, 'anon no puede leer clientes');

select ok(
  not (public.get_public_barbershop('shop-a') ? 'email')
  and not (public.get_public_barbershop('shop-a') ? 'plan')
  and jsonb_array_length(public.get_public_barbershop('shop-a') -> 'services') = 1,
  'La info pública de la barbería no incluye datos privados');

reset role;

select * from finish();
rollback;
