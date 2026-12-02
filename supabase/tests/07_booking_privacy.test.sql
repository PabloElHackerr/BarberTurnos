-- =============================================================================
-- Pruebas: una reserva pública no revela ni cambia datos de un cliente existente
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(23);

insert into auth.users (id, email) values ('a7000000-0000-4000-8000-0000000000a1', 'owner-g@test.local');
insert into barbershops (id, slug, name) values ('a7000000-0000-4000-8000-000000000001', 'privacidad-shop', 'Privacidad');
insert into barbershop_members (barbershop_id, user_id, role) values
  ('a7000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-0000000000a1', 'owner');
insert into staff (id, barbershop_id, display_name) values
  ('a7000000-0000-4000-8000-000000000011', 'a7000000-0000-4000-8000-000000000001', 'Barbero');
insert into services (id, barbershop_id, name, price, duration_min) values
  ('a7000000-0000-4000-8000-000000000021', 'a7000000-0000-4000-8000-000000000001', 'Corte', 25000, 30);
insert into staff_services (barbershop_id, staff_id, service_id) values
  ('a7000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000011', 'a7000000-0000-4000-8000-000000000021');
insert into working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
select 'a7000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000011', d, '09:00', '19:00'
from generate_series(0, 6) d;
insert into customers (barbershop_id, full_name, phone_e164, email) values
  ('a7000000-0000-4000-8000-000000000001', 'Clienta Registrada', '+573007000001', 'registrada@test.local'),
  ('a7000000-0000-4000-8000-000000000001', 'Cliente Sin Correo', '+573007000002', null);

create function pg_temp.at(p_hour text) returns timestamptz language sql as
  $$select ((now() at time zone 'America/Bogota')::date + 3 + p_hour::time) at time zone 'America/Bogota'$$;
create function pg_temp.book(p_hour text, p_name text, p_phone text, p_email text) returns jsonb language sql as
  $$select create_public_booking('privacidad-shop', 'a7000000-0000-4000-8000-000000000021', pg_temp.at(p_hour), p_name, p_phone, p_email)$$;

create temp table r (k text primary key, v jsonb);
insert into r values
  ('conocido', pg_temp.book('09:00', '  Otra   Persona ', '+573007000001', 'otra@test.local')),
  ('sin_correo', pg_temp.book('10:00', 'Alguien Mas', '+573007000002', 'alguien@test.local')),
  ('nuevo', pg_temp.book('11:00', 'Cliente Nuevo', '+573007000003', 'nuevo@test.local'));

-- Nombre
select is(get_booking_by_token(v ->> 'cancel_token') ->> 'customer_name', 'Otra Persona',
  '"Mi cita" muestra el nombre escrito al reservar, no el de la ficha') from r where k = 'conocido';
select ok(not (v::text || get_booking_by_token(v ->> 'cancel_token')::text) ~* 'registrada',
  'Ninguna respuesta pública contiene el nombre ni el correo guardados') from r where k = 'conocido';
select is((select full_name from customers where phone_e164 = '+573007000001'), 'Clienta Registrada',
  'La reserva pública no renombra la ficha');

-- Correo
select is((select email from customers where phone_e164 = '+573007000001'), 'registrada@test.local',
  'La reserva pública no cambia el correo de un cliente existente');
select is((select email from customers where phone_e164 = '+573007000002'), null,
  'Tampoco le añade un correo si no tenía');
select is((select email from customers where phone_e164 = '+573007000003'), 'nuevo@test.local',
  'Un cliente nuevo sí guarda su correo');
select is(
  (select array_agg(key order by key) from r, jsonb_object_keys(v) key where k = 'conocido'),
  (select array_agg(key order by key) from r, jsonb_object_keys(v) key where k = 'nuevo'),
  'La respuesta tiene los mismos campos exista o no el cliente');

-- Campos exactos de las respuestas públicas: añadir uno obliga a revisarlo aquí.
select is(
  (select array_agg(key order by key) from r, jsonb_object_keys(v) key where k = 'nuevo'),
  array['cancel_token','code','duration_min','ends_at','id','price','service_name','staff_id','staff_name','starts_at','status'],
  'Campos de la respuesta al reservar');
select is(
  (select array_agg(key order by key) from r, jsonb_object_keys(get_booking_by_token(v ->> 'cancel_token')) key where k = 'nuevo'),
  array['barbershop','can_cancel','cancellation_deadline','cancelled_at','code','customer_name','duration_min','ends_at','id',
        'price','service_name','staff_id','staff_name','starts_at','status'],
  'Campos de "Mi cita"');
select is(
  (select array_agg(key order by key) from r, jsonb_object_keys(get_booking_by_token(v ->> 'cancel_token') -> 'barbershop') key where k = 'nuevo'),
  array['address','allow_customer_cancellation','cancellation_min_notice_min','city','currency','locale','name','phone','slug','timezone','whatsapp_phone'],
  'Campos de la barbería en "Mi cita"');

-- Aviso del panel: el nombre de la reserva
select ok((select body like 'Otra Persona · %' from notifications where booking_id = (v ->> 'id')::uuid),
  'El aviso del panel usa el nombre de la reserva') from r where k = 'conocido';

-- El dueño
select set_config('request.jwt.claims', '{"sub":"a7000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$update customers set full_name = 'Nombre Corregido', email = 'corregido@test.local' where phone_e164 = '+573007000001'$$,
  'El panel sí cambia el nombre y el correo de la ficha');
select throws_ok($$update bookings set customer_name = 'Cambiado'$$, '42501', null,
  'El nombre guardado en una cita no se puede editar desde el panel');
reset role;
select is((select email from customers where phone_e164 = '+573007000001'), 'corregido@test.local', 'El correo del panel quedó guardado');
select is(get_booking_by_token(v ->> 'cancel_token') ->> 'customer_name', 'Otra Persona',
  'Cambiar la ficha no altera el nombre de la cita') from r where k = 'conocido';

set local role authenticated;
select lives_ok($$select admin_create_booking('a7000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000021',
  pg_temp.at('12:00'), 'Nombre Manual', '+573007000001', 'manual@test.local')$$, 'Reserva manual con un cliente existente');
reset role;
select is((select customer_name from bookings where starts_at = pg_temp.at('12:00')), 'Nombre Manual', 'La cita manual guarda su nombre');
select is((select full_name || '|' || email from customers where phone_e164 = '+573007000001'), 'Nombre Manual|manual@test.local',
  'La reserva manual sigue actualizando la ficha, como antes');
select is((select customer_name from bookings where starts_at = pg_temp.at('09:00')), 'Otra Persona', 'Y no toca las citas anteriores');

-- Filas antiguas o insertadas sin nombre: se toma el de la ficha
insert into bookings (barbershop_id, code, staff_id, service_id, customer_id, starts_at, ends_at, blocked_until, service_name, price, duration_min)
select barbershop_id, 'OLD-0001', 'a7000000-0000-4000-8000-000000000011', 'a7000000-0000-4000-8000-000000000021', id,
  pg_temp.at('15:00'), pg_temp.at('15:30'), pg_temp.at('15:30'), 'Corte', 0, 30
from customers where phone_e164 = '+573007000003';
select is((select customer_name from bookings where code = 'OLD-0001'), 'Cliente Nuevo', 'Sin nombre explícito usa el de la ficha');
select col_not_null('public', 'bookings', 'customer_name', 'Ninguna cita puede quedar sin nombre');
select ok(not exists (select 1 from bookings where btrim(customer_name) = ''), 'No hay nombres vacíos');
select ok(not has_table_privilege('anon', 'bookings', 'select'), 'El público sigue sin leer reservas');

select * from finish();
rollback;
