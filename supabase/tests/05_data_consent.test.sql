-- =============================================================================
-- Pruebas: autorización de tratamiento de datos personales
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(17);

insert into auth.users (id, email) values
  ('e0000000-0000-4000-8000-0000000000a1', 'owner-e1@test.local'),
  ('e0000000-0000-4000-8000-0000000000b1', 'owner-e2@test.local');
insert into barbershops (id, slug, name) values
  ('e0000000-0000-4000-8000-000000000001', 'consent-shop', 'Consent Shop'),
  ('e0000000-0000-4000-8000-000000000002', 'consent-otra', 'Otra');
insert into barbershop_members (barbershop_id, user_id, role) values
  ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-0000000000a1', 'owner'),
  ('e0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-0000000000b1', 'owner');
insert into staff (id, barbershop_id, display_name) values
  ('e0000000-0000-4000-8000-000000000011', 'e0000000-0000-4000-8000-000000000001', 'Barbero');
insert into services (id, barbershop_id, name, price, duration_min) values
  ('e0000000-0000-4000-8000-000000000021', 'e0000000-0000-4000-8000-000000000001', 'Corte', 25000, 30);
insert into staff_services (barbershop_id, staff_id, service_id) values
  ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000011', 'e0000000-0000-4000-8000-000000000021');
insert into working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
select 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000011', d, '09:00', '19:00'
from generate_series(0, 6) d;

delete from vault.secrets where name = 'booking_ticket_secret';
select vault.create_secret(repeat('a', 64), 'booking_ticket_secret');

create function pg_temp.book(p_version text, p_time time) returns jsonb language sql volatile as $$
  with p as (
    select 'v1.consent-shop.' || floor(extract(epoch from now()))::bigint || '.' ||
           encode(gen_random_bytes(16), 'hex') || '.' || repeat('1', 64) as body
  )
  select public.create_booking_with_ticket(
    body || '.' || encode(hmac(body, repeat('a', 64), 'sha256'), 'hex'), p_version, 'consent-shop',
    'e0000000-0000-4000-8000-000000000021', (current_date + 3 + p_time) at time zone 'America/Bogota',
    'Cliente Consiente', '+573009998877')
  from p;
$$;

select is((select count(*)::int from pg_proc where proname = 'create_booking_with_ticket'), 1,
  'No queda ninguna variante de la reserva sin consentimiento');

set local role anon;
select isnt(get_privacy_notice() ->> 'version', null, 'anon lee el texto vigente');
select throws_ok($$select pg_temp.book(null, '10:00')$$, 'PT400', 'consent_required', 'Sin autorización: rechazada');
select throws_ok($$select pg_temp.book('  ', '10:00')$$, 'PT400', 'consent_required', 'Versión vacía: rechazada');
select throws_ok($$select pg_temp.book('1999-01-01', '10:00')$$, 'PT409', 'consent_outdated', 'Versión no vigente: rechazada');
select lives_ok($$select pg_temp.book(get_privacy_notice() ->> 'version', '10:00')$$, 'Con la versión vigente: reserva creada');
select throws_ok($$select * from customer_consents$$, '42501', null, 'anon no lee autorizaciones');
reset role;

select is((select count(*)::int from bookings where barbershop_id = 'e0000000-0000-4000-8000-000000000001'), 1,
  'Los rechazos no guardaron reservas');
select results_eq(
  $$select c.notice_version, c.accepted_at = now(), b.customer_id = c.customer_id
    from customer_consents c join bookings b on b.id = c.booking_id
    where c.barbershop_id = 'e0000000-0000-4000-8000-000000000001'$$,
  $$select get_privacy_notice() ->> 'version', true, true$$,
  'Se guardan versión, fecha y hora, cliente y reserva');

select throws_ok($$update customer_consents set notice_version = notice_version$$, 'PT403', 'immutable_record',
  'Una autorización no se puede editar');
select throws_ok($$update privacy_notices set body = 'otro'$$, 'PT403', 'immutable_record', 'Un texto publicado no se puede editar');
select throws_ok($$delete from privacy_notices$$, 'PT403', 'immutable_record', 'Un texto publicado no se puede borrar');

-- Aislamiento
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from customer_consents), 1, 'El dueño ve las autorizaciones de su barbería');
select throws_ok($$delete from customer_consents$$, '42501', null, 'El dueño no puede borrarlas');
select throws_ok($$insert into customer_consents (barbershop_id, customer_id, booking_id, notice_version)
  select barbershop_id, customer_id, id, 'x' from bookings limit 1$$, '42501', null, 'El dueño no puede inventarlas');
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
select is((select count(*)::int from customer_consents), 0, 'Otra barbería no ve nada');
reset role;

-- Una versión futura no se aplica antes de su fecha
insert into privacy_notices (version, checkbox_text, body, published_at) values ('2999-01-01', 'x', 'x', now() + interval '1 day');
select isnt(get_privacy_notice() ->> 'version', '2999-01-01', 'Una versión programada no rige todavía');

select * from finish();
rollback;
