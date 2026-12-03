-- =============================================================================
-- Matriz completa de permisos y aislamiento entre barberías
-- =============================================================================
-- Recorre el catálogo: una tabla, vista o función nueva sin clasificar hace fallar
-- esta prueba hasta que alguien decida quién puede usarla.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(25);

-- ---------------------------------------------------------------------------
-- 1. Permisos exactos
-- ---------------------------------------------------------------------------
create temp view grants as
select c.relname::text as object, r as role,
  coalesce((select string_agg(p, ' ') from unnest(array['select','insert','update','delete','truncate','references','trigger']) p
            where has_table_privilege(r, c.oid, p)), '') as table_privileges,
  coalesce((select string_agg(a.attname, ' ' order by a.attname) from pg_attribute a
            where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
              and has_column_privilege(r, c.oid, a.attnum, 'update') and not has_table_privilege(r, c.oid, 'update')), '') as editable_columns
from pg_class c, unnest(array['anon', 'authenticated']) r
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f');

select is_empty($$select * from grants where role = 'anon' and table_privileges || editable_columns <> ''$$,
  'El público no tiene ningún permiso sobre ninguna tabla o vista');

select bag_eq(
  $$select object, table_privileges, editable_columns from grants where role = 'authenticated'$$,
  $$values
    ('barbershop_members', 'select', ''),
    ('barbershops', 'select', 'address allow_customer_cancellation auto_confirm buffer_min cancellation_min_notice_min city description email instagram_url logo_url max_active_bookings_per_phone max_bookings_per_ip_hour max_days_ahead min_notice_min name phone slot_interval_min timezone whatsapp_phone'),
    ('booking_events', 'select', ''),
    ('bookings', 'select', 'internal_notes'),
    ('customer_consents', 'select', ''),
    ('customer_overview', 'select', ''),
    ('customers', 'select', 'email full_name notes'),
    ('notification_outbox', '', ''),
    ('notifications', 'select', 'read_at'),
    ('platform_admins', '', ''),
    ('privacy_notices', 'select', ''),
    ('profiles', 'select', 'avatar_url full_name'),
    ('schedule_overrides', 'select insert update delete', ''),
    ('schedule_revisions', 'select', ''),
    ('services', 'select insert update delete', ''),
    ('staff', 'select insert update delete', ''),
    ('staff_services', 'select insert update delete', ''),
    ('time_blocks', 'select insert update delete', ''),
    ('working_hours', 'select insert update delete', '')$$,
  'Permisos exactos de los usuarios del panel en cada tabla');

create temp view callable as
select p.proname::text as name, has_function_privilege('anon', p.oid, 'execute') as by_anon,
       has_function_privilege('authenticated', p.oid, 'execute') as by_panel
from pg_proc p
where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));

select bag_eq($$select name from callable where by_anon$$,
  $$values ('cancel_booking_by_token'), ('create_booking_with_ticket'), ('get_available_dates'), ('get_available_slots'),
    ('get_booking_by_token'), ('get_privacy_notice'), ('get_public_barbershop')$$,
  'Funciones exactas que puede ejecutar el público');
select bag_eq($$select name from callable where by_panel and not by_anon$$,
  $$values ('admin_create_booking'), ('admin_create_service'), ('admin_create_time_block'), ('admin_dashboard_stats'),
    ('admin_regenerate_booking_link'), ('admin_reschedule_booking'), ('admin_set_schedule_override'), ('admin_set_weekly_hours'), ('admin_save_weekly_hours'),
    ('admin_update_booking_status'), ('is_manager'), ('is_member'), ('is_valid_timezone')$$,
  'Funciones exactas solo para usuarios del panel');

-- ---------------------------------------------------------------------------
-- 2. Dos barberías con datos en TODAS las tablas (todo se revierte)
-- ---------------------------------------------------------------------------
create function pg_temp.id(p text) returns uuid language sql immutable as $$select md5('matriz-' || p)::uuid$$;

insert into auth.users (id, email) values
  (pg_temp.id('owner-a'), 'owner-a@matriz.test'), (pg_temp.id('admin-a'), 'admin-a@matriz.test'),
  (pg_temp.id('staff-a'), 'staff-a@matriz.test'), (pg_temp.id('owner-b'), 'owner-b@matriz.test'),
  (pg_temp.id('nadie'), 'nadie@matriz.test');
insert into barbershops (id, slug, name) values (pg_temp.id('a'), 'matriz-a', 'Matriz A'), (pg_temp.id('b'), 'matriz-b', 'Matriz B');
insert into barbershop_members (barbershop_id, user_id, role) values
  (pg_temp.id('a'), pg_temp.id('owner-a'), 'owner'), (pg_temp.id('a'), pg_temp.id('admin-a'), 'admin'),
  (pg_temp.id('a'), pg_temp.id('staff-a'), 'staff'), (pg_temp.id('b'), pg_temp.id('owner-b'), 'owner');
insert into staff (id, barbershop_id, display_name) select pg_temp.id('st-' || s), pg_temp.id(s), 'Barbero ' || s from unnest(array['a','b']) s;
insert into services (id, barbershop_id, name, price, duration_min) select pg_temp.id('sv-' || s), pg_temp.id(s), 'Corte ' || s, 1000, 30 from unnest(array['a','b']) s;
insert into staff_services select pg_temp.id(s), pg_temp.id('st-' || s), pg_temp.id('sv-' || s) from unnest(array['a','b']) s;
insert into working_hours (barbershop_id, staff_id, weekday, start_time, end_time) select pg_temp.id(s), pg_temp.id('st-' || s), 1, '09:00', '18:00' from unnest(array['a','b']) s;
insert into schedule_overrides (barbershop_id, date, is_closed) select pg_temp.id(s), current_date + 9, true from unnest(array['a','b']) s;
insert into time_blocks (barbershop_id, starts_at, ends_at) select pg_temp.id(s), now() + interval '9 days', now() + interval '10 days' from unnest(array['a','b']) s;
insert into customers (id, barbershop_id, full_name, phone_e164) select pg_temp.id('cu-' || s), pg_temp.id(s), 'Cliente ' || s, '+573009000001' from unnest(array['a','b']) s;
insert into bookings (id, barbershop_id, code, staff_id, service_id, customer_id, starts_at, ends_at, blocked_until, service_name, price, duration_min)
select pg_temp.id('bk-' || s), pg_temp.id(s), 'MATRIZ-' || s, pg_temp.id('st-' || s), pg_temp.id('sv-' || s), pg_temp.id('cu-' || s),
  t, t + interval '30 minutes', t + interval '30 minutes', 'Corte', 1000, 30
from unnest(array['a','b']) s, (select date_trunc('hour', now()) + interval '2 days' as t) x;
insert into booking_events (barbershop_id, booking_id, event_type, actor) select pg_temp.id(s), pg_temp.id('bk-' || s), 'created', 'system' from unnest(array['a','b']) s;
insert into notifications (barbershop_id, booking_id, type, title) select pg_temp.id(s), pg_temp.id('bk-' || s), 'booking_created', 'x' from unnest(array['a','b']) s;
insert into customer_consents (barbershop_id, customer_id, booking_id, notice_version)
select pg_temp.id(s), pg_temp.id('cu-' || s), pg_temp.id('bk-' || s), (private.current_privacy_notice()).version from unnest(array['a','b']) s;

create temp table tenant_tables as
select c.table_name::text as t from information_schema.columns c join grants g on g.object = c.table_name and g.role = 'authenticated'
where c.table_schema = 'public' and c.column_name = 'barbershop_id' and g.table_privileges like '%select%';
create temp table base_tables as select t from tenant_tables where t <> 'customer_overview';
grant select on tenant_tables, base_tables to authenticated;

-- Copia de las filas de A, para intentar insertarlas como otro usuario.
do $$
declare t text;
begin
  for t in select x.t from base_tables x loop
    execute format('create temp table %I as select * from public.%I where barbershop_id = pg_temp.id(%L)', 'copia_' || t, t, 'a');
    execute format('grant select on %I to authenticated', 'copia_' || t);
  end loop;
end $$;

-- Tablas con al menos una fila visible de la barbería indicada.
create function pg_temp.visible(p_shop text) returns text language plpgsql as $$
declare t text; n int; r text := '';
begin
  for t in select x.t from tenant_tables x order by 1 loop
    execute format('select count(*) from public.%I where barbershop_id = pg_temp.id(%L)', t, p_shop) into n;
    if n > 0 then r := r || t || ' '; end if;
  end loop;
  return r;
end $$;

-- Intenta insertar, modificar y borrar filas de A en todas las tablas. Devuelve lo que SÍ logró.
-- Cada intento exitoso se deshace.
create function pg_temp.writes_on_a(p_only text[] default null) returns text language plpgsql as $$
declare t text; op text; q text; n int; r text := '';
begin
  for t in select x.t from base_tables x where p_only is null or x.t = any (p_only) order by 1 loop
    foreach op in array array['insert', 'update', 'delete'] loop
      q := case op
        when 'insert' then format('insert into public.%I overriding system value select * from %I', t, 'copia_' || t)
        when 'update' then format('update public.%I set %I = %I where barbershop_id = pg_temp.id(%L)', t, c, c, 'a')
        else format('delete from public.%I where barbershop_id = pg_temp.id(%L)', t, 'a') end
        from (select coalesce((select column_name::text from information_schema.columns
              where table_schema = 'public' and table_name = t and has_column_privilege('public.' || t, column_name, 'update')
              order by ordinal_position desc limit 1), 'barbershop_id') as c) y;
      begin
        execute q;
        get diagnostics n = row_count;
        if n > 0 then raise exception using errcode = 'P0099', message = 'logrado'; end if;
      exception
        when sqlstate 'P0099' then r := r || t || ':' || op || ' ';
        when insufficient_privilege then null;
        -- Llegar a una restricción significa que RLS lo dejó pasar.
        when integrity_constraint_violation then r := r || t || ':' || op || ' ';
      end;
    end loop;
  end loop;
  return r;
end $$;

create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true); end $$;

set local role authenticated;

select pg_temp.as_user('owner-a');
select is(pg_temp.visible('a'), (select string_agg(t, ' ' order by t) || ' ' from tenant_tables),
  'Control: hay datos en todas las tablas y su dueño los ve');
select is(pg_temp.visible('b'), '', 'El dueño de A no ve nada de B');
select is(pg_temp.writes_on_a(array['services', 'time_blocks', 'bookings', 'customers', 'barbershop_members', 'notifications', 'customer_consents', 'booking_events']),
  'bookings:update customers:update notifications:update services:insert services:update services:delete time_blocks:insert time_blocks:update time_blocks:delete ',
  'Control: el dueño escribe en su barbería justo lo permitido (y no se añade miembros ni altera el historial)');

select pg_temp.as_user('owner-b');
select is(pg_temp.visible('a'), '', 'El dueño de B no ve nada de A, en ninguna tabla');
select is(pg_temp.writes_on_a(), '', 'El dueño de B no inserta, modifica ni borra nada de A, en ninguna tabla');
select is((select count(*)::int from profiles where id = pg_temp.id('owner-a')), 0, 'Ni ve los perfiles del equipo de A');
select is((select count(*)::int from barbershops where id = pg_temp.id('a')), 0, 'Ni la configuración de A');
select throws_ok($$insert into services (barbershop_id, name, price, duration_min) values (pg_temp.id('a'), 'Intruso', 1, 30)$$, '42501', null,
  'Ni crea filas nuevas a nombre de A');
select throws_ok($$update services set barbershop_id = pg_temp.id('a') where id = pg_temp.id('sv-b')$$, '42501', null,
  'Ni traslada las suyas a A');

select pg_temp.as_user('nadie');
select is(pg_temp.visible('a') || pg_temp.visible('b'), '', 'Un usuario sin barbería no ve nada');
select is(pg_temp.writes_on_a(), '', 'Ni escribe nada');

select pg_temp.as_user('staff-a');
select is(pg_temp.writes_on_a(),
  'bookings:update customers:update notifications:update time_blocks:insert time_blocks:update time_blocks:delete ',
  'El barbero solo edita notas, clientes, avisos leídos y bloqueos');
select is_empty($$update barbershops set name = 'Cambiada' where id = pg_temp.id('a') returning 1$$, 'El barbero no cambia la configuración');
select throws_ok($$update barbershop_members set role = 'owner' where user_id = pg_temp.id('staff-a')$$, '42501', null,
  'El barbero no puede ascenderse');

select pg_temp.as_user('admin-a');
select isnt_empty($$update barbershops set name = 'Matriz A2' where id = pg_temp.id('a') returning 1$$, 'El administrador sí cambia la configuración');
select throws_ok($$update barbershops set plan = 'pro' where id = pg_temp.id('a')$$, '42501', null, 'Pero no el plan');

-- ---------------------------------------------------------------------------
-- 3. Funciones del panel con identificadores ajenos
-- ---------------------------------------------------------------------------
reset role;
create temp table calls (fn text, q text, managers_only boolean);
grant select on calls to authenticated;
insert into calls values
  ('admin_create_booking', $$select admin_create_booking(pg_temp.id('a'), pg_temp.id('sv-a'), now() + interval '3 days', 'Intruso', '+573009000009', null, null, null, true)$$, false),
  ('admin_reschedule_booking', $$select admin_reschedule_booking(pg_temp.id('bk-a'), now() + interval '3 days', null, null, true)$$, false),
  ('admin_update_booking_status', $$select admin_update_booking_status(pg_temp.id('bk-a'), 'cancelled')$$, false),
  ('admin_regenerate_booking_link', $$select admin_regenerate_booking_link(pg_temp.id('bk-a'))$$, false),
  ('admin_dashboard_stats', $$select admin_dashboard_stats(pg_temp.id('a'))$$, false),
  ('admin_create_time_block', $$select admin_create_time_block(pg_temp.id('a'), null, now(), now() + interval '1 hour')$$, false),
  ('admin_create_service', $$select admin_create_service(pg_temp.id('a'), 'Intruso', null, 1, 30)$$, true),
  ('admin_set_schedule_override', $$select admin_set_schedule_override(pg_temp.id('a'), current_date + 8, true)$$, true),
  ('admin_set_weekly_hours', $$select admin_set_weekly_hours(pg_temp.id('st-a'), '[]')$$, true),
  ('admin_save_weekly_hours', $$select admin_save_weekly_hours(pg_temp.id('st-a'), '[]')$$, true);

select is_empty($$select name from callable where name like 'admin\_%' except select fn from calls$$,
  'Todas las funciones del panel están en esta prueba');

-- Devuelve las que NO respondieron "forbidden".
create function pg_temp.allowed(p_managers_only boolean default null) returns text language plpgsql as $$
declare c record; r text := '';
begin
  for c in select * from calls where p_managers_only is null or managers_only = p_managers_only order by fn loop
    begin
      execute c.q;
      r := r || c.fn || ' ';
    exception when sqlstate 'PT403' then null;
    end;
  end loop;
  return r;
end $$;

set local role authenticated;
select pg_temp.as_user('owner-b');
select is(pg_temp.allowed(), '', 'El dueño de B no puede usar ninguna función sobre A');
select throws_ok($$select admin_create_booking(pg_temp.id('b'), pg_temp.id('sv-a'), now() + interval '3 days', 'Mezcla', '+573009000009', null, null, null, true)$$,
  'PT404', 'service_not_found', 'Ni mezclar un servicio de A en su propia barbería');
select pg_temp.as_user('nadie');
select is(pg_temp.allowed(), '', 'Un usuario sin barbería tampoco');
select pg_temp.as_user('staff-a');
select is(pg_temp.allowed(true), '', 'El barbero no puede usar las funciones del dueño');
reset role;

select * from finish();
rollback;
