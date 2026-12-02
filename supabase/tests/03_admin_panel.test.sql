-- =============================================================================
-- Pruebas: funciones y vistas del panel administrativo
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(22);

insert into auth.users (id, email) values
  ('c0000000-0000-4000-8000-0000000000a1', 'owner-a@panel.test'),
  ('c0000000-0000-4000-8000-0000000000a2', 'staff-a@panel.test'),
  ('c0000000-0000-4000-8000-0000000000b1', 'owner-b@panel.test');

insert into barbershops (id, slug, name) values
  ('c0000000-0000-4000-8000-00000000000a', 'panel-a', 'Panel A'),
  ('c0000000-0000-4000-8000-00000000000b', 'panel-b', 'Panel B');

insert into barbershop_members (barbershop_id, user_id, role) values
  ('c0000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-0000000000a1', 'owner'),
  ('c0000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-0000000000a2', 'staff'),
  ('c0000000-0000-4000-8000-00000000000b', 'c0000000-0000-4000-8000-0000000000b1', 'owner');

insert into staff (id, barbershop_id, display_name) values
  ('c0000000-0000-4000-8000-0000000005aa', 'c0000000-0000-4000-8000-00000000000a', 'Barbero A'),
  ('c0000000-0000-4000-8000-0000000005bb', 'c0000000-0000-4000-8000-00000000000b', 'Barbero B');

insert into customers (id, barbershop_id, full_name, phone_e164) values
  ('c0000000-0000-4000-8000-0000000004aa', 'c0000000-0000-4000-8000-00000000000a', 'Cliente A', '+573002000001'),
  ('c0000000-0000-4000-8000-0000000004bb', 'c0000000-0000-4000-8000-00000000000b', 'Cliente B', '+573002000002');

create function pg_temp.login(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

select ok(
  not has_function_privilege('anon', 'public.admin_set_weekly_hours(uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.admin_dashboard_stats(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.admin_regenerate_booking_link(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.admin_create_service(uuid, text, text, numeric, integer, boolean)', 'execute'),
  'anon no puede ejecutar funciones del panel');

select ok(not has_table_privilege('anon', 'public.customer_overview', 'select'),
  'anon no puede leer la vista de clientes');

-- -----------------------------------------------------------------------------
-- Dueño de A
-- -----------------------------------------------------------------------------
select pg_temp.login('c0000000-0000-4000-8000-0000000000a1');
set local role authenticated;

select is(
  public.admin_set_weekly_hours('c0000000-0000-4000-8000-0000000005aa',
    '[{"weekday":1,"start_time":"09:00","end_time":"13:00"},{"weekday":1,"start_time":"14:00","end_time":"19:00"},
      {"weekday":2,"start_time":"09:00","end_time":"19:00"}]'::jsonb),
  3, 'El dueño guarda el horario semanal (3 tramos)');

select is(
  public.admin_set_weekly_hours('c0000000-0000-4000-8000-0000000005aa',
    '[{"weekday":3,"start_time":"10:00","end_time":"18:00"}]'::jsonb),
  1, 'Guardar de nuevo REEMPLAZA el horario completo');

select is((select count(*)::int from working_hours where staff_id = 'c0000000-0000-4000-8000-0000000005aa'), 1,
  'Solo queda el horario nuevo');

select throws_ok(
  $$select public.admin_set_weekly_hours('c0000000-0000-4000-8000-0000000005aa',
    '[{"weekday":1,"start_time":"09:00","end_time":"13:00"},{"weekday":1,"start_time":"12:00","end_time":"15:00"}]'::jsonb)$$,
  'PT409', 'overlapping_hours', 'Tramos que se solapan: rechazado');

select is((select count(*)::int from working_hours where staff_id = 'c0000000-0000-4000-8000-0000000005aa'), 1,
  'Un error no deja el horario a medias (la transacción se revierte)');

select throws_ok(
  $$select public.admin_set_weekly_hours('c0000000-0000-4000-8000-0000000005aa',
    '[{"weekday":1,"start_time":"15:00","end_time":"09:00"}]'::jsonb)$$,
  'PT400', 'invalid_hours', 'Hora de cierre antes de la apertura: rechazado');

select throws_ok(
  $$select public.admin_set_weekly_hours('c0000000-0000-4000-8000-0000000005bb', '[]'::jsonb)$$,
  'PT403', 'forbidden', 'A no puede cambiar el horario de un barbero de B');

select isnt(
  public.admin_create_service('c0000000-0000-4000-8000-00000000000a', 'Corte premium', 'Con lavado', 45000, 45),
  null, 'El dueño crea un servicio');

select is(
  (select count(*)::int from staff_services ss join services s on s.id = ss.service_id where s.name = 'Corte premium'),
  1, 'El servicio nuevo queda asignado a los barberos activos');

select throws_ok(
  $$select public.admin_create_service('c0000000-0000-4000-8000-00000000000a', 'Gratis', null, -1, 30)$$,
  'PT400', 'invalid_service', 'Precio negativo: rechazado');

select throws_ok(
  $$select public.admin_create_service('c0000000-0000-4000-8000-00000000000b', 'Intruso', null, 1, 30)$$,
  'PT403', 'forbidden', 'A no puede crear servicios en B');

select is(
  (public.admin_dashboard_stats('c0000000-0000-4000-8000-00000000000a') ->> 'customers')::int,
  1, 'Indicadores: cuenta solo los clientes de su barbería');

select throws_ok(
  $$select public.admin_dashboard_stats('c0000000-0000-4000-8000-00000000000b')$$,
  'PT403', 'forbidden', 'A no puede ver los indicadores de B');

select results_eq('select full_name from customer_overview', $$values ('Cliente A')$$,
  'La vista de clientes respeta RLS: A solo ve sus clientes');

-- Reserva manual y nuevo enlace
select public.admin_set_weekly_hours('c0000000-0000-4000-8000-0000000005aa',
  (select jsonb_agg(jsonb_build_object('weekday', d, 'start_time', '08:00', 'end_time', '20:00')) from generate_series(0, 6) d));

create temp table manual as
select public.admin_create_booking(
  'c0000000-0000-4000-8000-00000000000a',
  (select id from services where name = 'Corte premium'),
  ((current_date + 3) + time '10:00') at time zone 'America/Bogota',
  'Cliente Teléfono', '+573002000009') as r;

select isnt((select r ->> 'cancel_token' from manual), null, 'La reserva manual devuelve el enlace para el cliente');

create temp table relink as
select public.admin_regenerate_booking_link(((select r ->> 'id' from manual))::uuid) as token;

select ok(
  public.get_booking_by_token((select token from relink)) is not null
  and public.get_booking_by_token((select r ->> 'cancel_token' from manual)) is null,
  'El nuevo enlace funciona y el anterior queda invalidado');

reset role;

-- -----------------------------------------------------------------------------
-- Barbero (staff) de A: ve la agenda, no configura
-- -----------------------------------------------------------------------------
select pg_temp.login('c0000000-0000-4000-8000-0000000000a2');
set local role authenticated;

select throws_ok(
  $$select public.admin_set_weekly_hours('c0000000-0000-4000-8000-0000000005aa', '[]'::jsonb)$$,
  'PT403', 'forbidden', 'Un barbero (staff) no puede cambiar el horario semanal');

select throws_ok(
  $$select public.admin_create_service('c0000000-0000-4000-8000-00000000000a', 'Nuevo', null, 1, 30)$$,
  'PT403', 'forbidden', 'Un barbero (staff) no puede crear servicios');

select lives_ok(
  $$select public.admin_dashboard_stats('c0000000-0000-4000-8000-00000000000a')$$,
  'Un barbero sí ve los indicadores de su barbería');

reset role;

-- -----------------------------------------------------------------------------
-- Dueño de B no ve a los clientes de A en la vista
-- -----------------------------------------------------------------------------
select pg_temp.login('c0000000-0000-4000-8000-0000000000b1');
set local role authenticated;

select results_eq('select full_name from customer_overview', $$values ('Cliente B')$$,
  'B solo ve sus propios clientes en la vista');

reset role;

select * from finish();
rollback;
