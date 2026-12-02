-- =============================================================================
-- Agendas generadas: toda hora ofrecida se puede reservar y ninguna otra
-- =============================================================================
-- 60 agendas con semilla fija (repetibles): horarios partidos, margen, intervalo,
-- duraciones, citas y bloqueos distintos. Para cada una se recalcula la disponibilidad
-- minuto a minuto con otro método y se compara con lo que ve el público.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(5);

insert into barbershops (id, slug, name, min_notice_min, max_active_bookings_per_phone) values
  ('aa000000-0000-4000-8000-000000000001', 'agenda-generada', 'Generada', 0, 50);
insert into staff (id, barbershop_id, display_name) values
  ('aa000000-0000-4000-8000-000000000011', 'aa000000-0000-4000-8000-000000000001', 'Barbero');
insert into services (id, barbershop_id, name, price, duration_min) values
  ('aa000000-0000-4000-8000-000000000021', 'aa000000-0000-4000-8000-000000000001', 'Variable', 1000, 30);
insert into staff_services values
  ('aa000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-000000000011', 'aa000000-0000-4000-8000-000000000021');
insert into customers (id, barbershop_id, full_name, phone_e164) values
  ('aa000000-0000-4000-8000-000000000031', 'aa000000-0000-4000-8000-000000000001', 'Cliente', '+573010000001');

create temp table outcome (agenda int, offered int, problem text);

do $$
declare
  c_shop constant uuid := 'aa000000-0000-4000-8000-000000000001';
  c_staff constant uuid := 'aa000000-0000-4000-8000-000000000011';
  c_service constant uuid := 'aa000000-0000-4000-8000-000000000021';
  v_day date := (now() at time zone 'America/Bogota')::date + 10;
  v_zero timestamptz := v_day::timestamp at time zone 'America/Bogota';
  v_step int; v_buffer int; v_duration int; v_open1 int; v_close1 int; v_open2 int; v_close2 int;
  v_start int; v_len int; v_minute int; v_ok boolean;
  v_expected int[]; v_offered int[];
  v_work boolean[]; v_free boolean[];
  v_booked boolean; v_bad text;
begin
  perform setseed(0.42);
  for agenda in 1..60 loop
    delete from bookings where barbershop_id = c_shop;
    delete from time_blocks where barbershop_id = c_shop;
    delete from working_hours where barbershop_id = c_shop;

    v_step := (array[5, 10, 15, 20, 30, 60])[1 + floor(random() * 6)::int];
    v_buffer := (array[0, 0, 5, 10, 15])[1 + floor(random() * 5)::int];
    v_duration := (array[15, 20, 30, 45, 60, 90])[1 + floor(random() * 6)::int];
    v_open1 := 420 + 15 * floor(random() * 12)::int;
    v_close1 := v_open1 + 60 + 15 * floor(random() * 16)::int;
    v_open2 := v_close1 + 15 * floor(random() * 6)::int;          -- 0 = tramos pegados, sin descanso
    v_close2 := least(v_open2 + 60 + 15 * floor(random() * 20)::int, 1439);
    update barbershops set slot_interval_min = v_step, buffer_min = v_buffer where id = c_shop;
    update services set duration_min = v_duration where id = c_service;
    insert into working_hours (barbershop_id, staff_id, weekday, start_time, end_time) values
      (c_shop, c_staff, extract(dow from v_day), time '00:00' + make_interval(mins => v_open1), time '00:00' + make_interval(mins => v_close1)),
      (c_shop, c_staff, extract(dow from v_day), time '00:00' + make_interval(mins => v_open2), time '00:00' + make_interval(mins => v_close2));

    -- Minuto a minuto del día (posición = minuto + 1).
    select array_agg((m >= v_open1 and m < v_close1) or (m >= v_open2 and m < v_close2) order by m) into v_work from generate_series(0, 1619) m;
    v_free := array_fill(true, array[1620]);

    for i in 1..floor(random() * 5)::int loop
      v_start := v_open1 + 5 * floor(random() * 100)::int;
      v_len := (array[15, 20, 30, 45, 60])[1 + floor(random() * 5)::int];
      begin
        insert into bookings (barbershop_id, code, staff_id, service_id, customer_id, starts_at, ends_at, blocked_until, service_name, price, duration_min)
        values (c_shop, 'GEN-' || agenda || '-' || i, c_staff, c_service, 'aa000000-0000-4000-8000-000000000031',
                v_zero + make_interval(mins => v_start), v_zero + make_interval(mins => v_start + v_len),
                v_zero + make_interval(mins => v_start + v_len + v_buffer), 'x', 0, v_len);
        for m in v_start..least(v_start + v_len + v_buffer - 1, 1619) loop v_free[m + 1] := false; end loop;
      exception when exclusion_violation then null;  -- chocó con otra generada: no cuenta
      end;
    end loop;
    for i in 1..floor(random() * 3)::int loop
      v_start := v_open1 + 5 * floor(random() * 100)::int;
      v_len := 10 + 5 * floor(random() * 20)::int;
      insert into time_blocks (barbershop_id, starts_at, ends_at)
      values (c_shop, v_zero + make_interval(mins => v_start), v_zero + make_interval(mins => v_start + v_len));
      for m in v_start..least(v_start + v_len - 1, 1619) loop v_free[m + 1] := false; end loop;
    end loop;

    -- Cálculo independiente. Dos tramos pegados forman uno solo (misma cuadrícula).
    v_expected := '{}';
    for v_minute in 0..1439 loop
      v_ok := false;
      if v_open2 = v_close1 then
        v_ok := v_minute >= v_open1 and (v_minute - v_open1) % v_step = 0;
      else
        v_ok := (v_minute >= v_open1 and v_minute < v_close1 and (v_minute - v_open1) % v_step = 0)
             or (v_minute >= v_open2 and (v_minute - v_open2) % v_step = 0);
      end if;
      if v_ok
        and not (false = any (v_work[v_minute + 1 : v_minute + v_duration]))
        and not (false = any (v_free[v_minute + 1 : v_minute + v_duration + v_buffer])) then
        v_expected := v_expected || v_minute;
      end if;
    end loop;

    select coalesce(array_agg((extract(epoch from s.starts_at - v_zero) / 60)::int order by s.starts_at), '{}') into v_offered
    from get_available_slots('agenda-generada', c_service, v_day) s;
    v_bad := case when v_offered is distinct from v_expected
      then format('ofrecidas %s, esperadas %s', v_offered, v_expected) end;

    -- Reservar cada 5 minutos: funciona justo en las ofrecidas (cada intento se deshace).
    for v_minute in select generate_series(v_open1 - 30, least(v_close2 + 30, 1435), 5) loop
      v_booked := false;
      begin
        perform create_public_booking('agenda-generada', c_service, v_zero + make_interval(mins => v_minute), 'Cliente', '+573010000001');
        raise exception using errcode = 'P0099', message = 'deshacer';
      exception
        when sqlstate 'P0099' then v_booked := true;
        when sqlstate 'PT409' then null;
      end;
      if v_booked is distinct from (v_minute = any (v_offered)) then
        v_bad := coalesce(v_bad || '; ', '') || format('minuto %s: ofrecida=%s reservada=%s', v_minute, v_minute = any (v_offered), v_booked);
      end if;
    end loop;

    if (v_day in (select get_available_dates('agenda-generada', c_service, v_day, v_day))) is distinct from (cardinality(v_offered) > 0) then
      v_bad := coalesce(v_bad || '; ', '') || 'el calendario de días no coincide con las horas';
    end if;
    insert into outcome values (agenda, cardinality(v_offered), v_bad);
  end loop;
end $$;

select is((select count(*)::int from outcome), 60, 'Se evaluaron 60 agendas');
select is((select string_agg(agenda || ': ' || problem, E'\n') from outcome where problem is not null), null,
  'En todas: lo ofrecido = lo calculado aparte = lo que se puede reservar');
select ok((select count(*) > 40 from outcome where offered > 0), 'Control: la mayoría tiene horas libres');
select ok((select count(distinct offered) > 10 from outcome), 'Control: las agendas son variadas');
select is((select count(*)::int from bookings a join bookings b on a.staff_id = b.staff_id and a.id < b.id
  where a.barbershop_id = 'aa000000-0000-4000-8000-000000000001'
    and tstzrange(a.starts_at, a.blocked_until) && tstzrange(b.starts_at, b.blocked_until)), 0, 'Ninguna cita cruzada');

select * from finish();
rollback;
