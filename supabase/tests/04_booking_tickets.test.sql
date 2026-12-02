-- =============================================================================
-- Pruebas: ticket firmado de un solo uso para la reserva pública
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(25);

insert into barbershops (id, slug, name) values
  ('d0000000-0000-4000-8000-000000000001', 'ticket-shop', 'Ticket Shop'),
  ('d0000000-0000-4000-8000-000000000002', 'ticket-otra', 'Otra');
insert into staff (id, barbershop_id, display_name) values
  ('d0000000-0000-4000-8000-000000000011', 'd0000000-0000-4000-8000-000000000001', 'Barbero');
insert into services (id, barbershop_id, name, price, duration_min) values
  ('d0000000-0000-4000-8000-000000000021', 'd0000000-0000-4000-8000-000000000001', 'Corte', 25000, 30);
insert into staff_services (barbershop_id, staff_id, service_id) values
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000011', 'd0000000-0000-4000-8000-000000000021');
insert into working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
select 'd0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000011', d, '09:00', '19:00'
from generate_series(0, 6) d;

delete from vault.secrets where name = 'booking_ticket_secret';
select vault.create_secret(repeat('a', 64), 'booking_ticket_secret');

create function pg_temp.ticket(
  p_id text default null, p_slug text default 'ticket-shop',
  p_age interval default '0', p_secret text default repeat('a', 64), p_ip text default repeat('1', 64)
) returns text language sql volatile as $$
  with p as (
    select 'v1.' || p_slug || '.' || floor(extract(epoch from now() - p_age))::bigint || '.' ||
           coalesce(p_id, encode(gen_random_bytes(16), 'hex')) || '.' || p_ip as body
  )
  select body || '.' || encode(hmac(body, p_secret, 'sha256'), 'hex') from p;
$$;

create function pg_temp.book(p_ticket text, p_time time, p_slug text default 'ticket-shop')
returns jsonb language sql volatile as $$
  select public.create_booking_with_ticket(p_ticket, public.get_privacy_notice() ->> 'version', p_slug, 'd0000000-0000-4000-8000-000000000021',
    (current_date + 3 + p_time) at time zone 'America/Bogota', 'Cliente Ticket',
    '+57300' || (floor(random() * 8999999) + 1000000)::int::text);
$$;

-- Permisos
select ok(not has_function_privilege('anon', 'public.create_public_booking(text, uuid, timestamptz, text, text, text, text, uuid)', 'execute'),
  'anon no puede reservar sin ticket');
select ok(not has_function_privilege('authenticated', 'public.create_public_booking(text, uuid, timestamptz, text, text, text, text, uuid)', 'execute'),
  'authenticated tampoco puede reservar sin ticket');
select ok(not has_function_privilege('anon', 'private.consume_booking_ticket(text, public.barbershops)', 'execute')
      and not has_function_privilege('authenticated', 'private.consume_booking_ticket(text, public.barbershops)', 'execute'),
  'La verificación interna no es ejecutable desde fuera');
select ok(not has_schema_privilege('anon', 'vault', 'usage') and not has_schema_privilege('authenticated', 'vault', 'usage'),
  'Ni anon ni authenticated acceden a Vault');
select ok(not has_table_privilege('anon', 'private.used_booking_tickets', 'select')
      and not has_table_privilege('authenticated', 'private.used_booking_tickets', 'select'),
  'Nadie desde fuera lee los tickets usados');

set local role anon;

select throws_ok($$select pg_temp.book(null, '10:00')$$, 'PT403', 'ticket_invalid', 'Sin ticket: rechazada');
select throws_ok($$select pg_temp.book('v1.loquesea', '10:00')$$, 'PT403', 'ticket_invalid', 'Formato inventado: rechazada');
select throws_ok($$select pg_temp.book(pg_temp.ticket(p_secret => repeat('b', 64)), '10:00')$$,
  'PT403', 'ticket_invalid', 'Firmado con otro secreto: rechazada');
select throws_ok($$select pg_temp.book(replace(pg_temp.ticket(), repeat('1', 64), repeat('2', 64)), '10:00')$$,
  'PT403', 'ticket_invalid', 'Con la IP alterada: rechazada');
select throws_ok($$select pg_temp.book(pg_temp.ticket(p_slug => 'ticket-otra'), '10:00')$$,
  'PT403', 'ticket_invalid', 'Ticket de otra barbería: rechazada');
select throws_ok($$select pg_temp.book(pg_temp.ticket(p_age => '10 minutes 2 seconds'), '10:00')$$,
  'PT403', 'ticket_expired', 'Caducado: rechazada');
select throws_ok($$select pg_temp.book(pg_temp.ticket(p_age => '-5 minutes'), '10:00')$$,
  'PT403', 'ticket_invalid', 'Emitido en el futuro: rechazada');

select lives_ok($$select pg_temp.book(pg_temp.ticket(p_id => repeat('c', 32)), '10:00')$$, 'Ticket válido: reserva creada');
select throws_ok($$select pg_temp.book(pg_temp.ticket(p_id => repeat('c', 32)), '11:00')$$,
  'PT409', 'ticket_used', 'Reutilizado: rechazada');
select throws_ok($$select pg_temp.book(pg_temp.ticket(p_id => repeat('d', 32)), '10:00')$$,
  'PT409', 'slot_unavailable', 'Hora ocupada: conserva el error de siempre');
select lives_ok($$select pg_temp.book(pg_temp.ticket(p_id => repeat('d', 32)), '11:00')$$,
  'El ticket de un intento fallido sigue sirviendo');

reset role;

select is((select count(*)::int from bookings where barbershop_id = 'd0000000-0000-4000-8000-000000000001'), 2,
  'Los rechazos no guardaron nada');

-- Límite por IP y hora
update barbershops set max_bookings_per_ip_hour = 2 where id = 'd0000000-0000-4000-8000-000000000001';
set local role anon;
select throws_ok($$select pg_temp.book(pg_temp.ticket(), '13:00')$$,
  'PT429', 'rate_limited', 'Tercera reserva desde la misma conexión: rechazada');
select lives_ok($$select pg_temp.book(pg_temp.ticket(p_ip => repeat('9', 64)), '13:00')$$,
  'Otra conexión sí puede reservar');
reset role;
update private.used_booking_tickets set used_at = now() - interval '61 minutes' where ticket_id = repeat('c', 32);
select lives_ok($$select pg_temp.book(pg_temp.ticket(), '14:00')$$, 'Pasada una hora vuelve a poder reservar');
select throws_ok($$update barbershops set max_bookings_per_ip_hour = 0 where slug = 'ticket-shop'$$,
  '23514', null, 'El límite no puede ser 0');
select ok(not has_function_privilege('anon', 'private.enforce_ip_rate_limit(text, public.barbershops)', 'execute'),
  'El control del límite no es ejecutable desde fuera');
select ok(has_function_privilege('anon', 'public.create_booking_with_ticket(text, text, text, uuid, timestamptz, text, text, text, text, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.create_booking_with_ticket(text, text, text, uuid, timestamptz, text, text, text, text, uuid)', 'execute'),
  'Solo anon reserva con ticket');
delete from private.used_booking_tickets
where barbershop_id = 'd0000000-0000-4000-8000-000000000001' and ticket_id not in (repeat('c', 32), repeat('d', 32));

-- Limpieza
update private.used_booking_tickets set used_at = now() - interval '3 hours' where ticket_id = repeat('c', 32);
select private.purge_used_booking_tickets();
select is((select array_agg(ticket_id) from private.used_booking_tickets
           where barbershop_id = 'd0000000-0000-4000-8000-000000000001'), array[repeat('d', 32)],
  'La limpieza borra solo los tickets antiguos');

-- Sin secreto configurado se rechaza todo (falla cerrado)
delete from vault.secrets where name = 'booking_ticket_secret';
select throws_ok($$select pg_temp.book(pg_temp.ticket(), '12:00')$$,
  'PT503', 'tickets_not_configured', 'Sin secreto en Vault: ninguna reserva pública');

select * from finish();
rollback;
