-- =============================================================================
-- 003 · Motor de disponibilidad
-- =============================================================================
-- Disponibilidad = horario laboral − (reservas activas + margen + bloqueos)
-- Se calcula con multirangos de Postgres (tstzmultirange), que restan intervalos
-- de forma exacta. Las horas candidatas se generan cada slot_interval_min desde
-- el inicio de cada tramo laboral, y una hora es válida solo si el servicio
-- COMPLETO cabe en un tramo libre.
-- =============================================================================

-- Errores de negocio con código legible por la app.
-- Los códigos PTxxx hacen que la API de Supabase (PostgREST) responda con ese HTTP status.
create or replace function private.fail(p_code text, p_sqlstate text default 'PT400')
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = p_sqlstate, message = p_code;
end;
$$;

-- "Hoy" en la zona horaria de la barbería.
create or replace function private.local_today(p_timezone text)
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone p_timezone)::date;
$$;

-- Convierte una fecha + hora local de la barbería en un instante absoluto.
create or replace function private.local_to_instant(p_date date, p_time time, p_timezone text)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (p_date + p_time) at time zone p_timezone;
$$;

-- -----------------------------------------------------------------------------
-- Horario laboral efectivo de un barbero en una fecha
-- Prioridad:
--   1. Cierre de toda la barbería ese día (festivo)          → sin horario
--   2. Excepción propia del barbero (cierre u horario especial)
--   3. Horario especial de toda la barbería ese día
--   4. Horario semanal del barbero
-- -----------------------------------------------------------------------------
create or replace function private.working_ranges(
  p_barbershop_id uuid,
  p_staff_id uuid,
  p_date date,
  p_timezone text
)
returns tstzmultirange
language plpgsql
stable
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.schedule_overrides o
    where o.barbershop_id = p_barbershop_id and o.staff_id is null
      and o.date = p_date and o.is_closed
  ) then
    return '{}'::tstzmultirange;
  end if;

  if exists (
    select 1 from public.schedule_overrides o
    where o.staff_id = p_staff_id and o.date = p_date
  ) then
    if exists (
      select 1 from public.schedule_overrides o
      where o.staff_id = p_staff_id and o.date = p_date and o.is_closed
    ) then
      return '{}'::tstzmultirange;
    end if;

    return coalesce((
      select range_agg(tstzrange(
        private.local_to_instant(p_date, o.start_time, p_timezone),
        private.local_to_instant(p_date, o.end_time, p_timezone), '[)'))
      from public.schedule_overrides o
      where o.staff_id = p_staff_id and o.date = p_date and not o.is_closed
    ), '{}'::tstzmultirange);
  end if;

  if exists (
    select 1 from public.schedule_overrides o
    where o.barbershop_id = p_barbershop_id and o.staff_id is null and o.date = p_date
  ) then
    return coalesce((
      select range_agg(tstzrange(
        private.local_to_instant(p_date, o.start_time, p_timezone),
        private.local_to_instant(p_date, o.end_time, p_timezone), '[)'))
      from public.schedule_overrides o
      where o.barbershop_id = p_barbershop_id and o.staff_id is null
        and o.date = p_date and not o.is_closed
    ), '{}'::tstzmultirange);
  end if;

  return coalesce((
    select range_agg(tstzrange(
      private.local_to_instant(p_date, w.start_time, p_timezone),
      private.local_to_instant(p_date, w.end_time, p_timezone), '[)'))
    from public.working_hours w
    where w.staff_id = p_staff_id
      and w.weekday = extract(dow from p_date)::smallint
  ), '{}'::tstzmultirange);
end;
$$;

-- -----------------------------------------------------------------------------
-- Tiempo ocupado de un barbero en una ventana: reservas activas (con margen)
-- + bloqueos del barbero + bloqueos de toda la barbería.
-- -----------------------------------------------------------------------------
create or replace function private.busy_ranges(
  p_barbershop_id uuid,
  p_staff_id uuid,
  p_window tstzrange,
  p_exclude_booking_id uuid default null
)
returns tstzmultirange
language sql
stable
set search_path = ''
as $$
  select coalesce(range_agg(r), '{}'::tstzmultirange)
  from (
    select tstzrange(b.starts_at, b.blocked_until, '[)') as r
    from public.bookings b
    where b.staff_id = p_staff_id
      and b.status in ('pending', 'confirmed')
      and tstzrange(b.starts_at, b.blocked_until, '[)') && p_window
      and (p_exclude_booking_id is null or b.id <> p_exclude_booking_id)
    union all
    select tstzrange(t.starts_at, t.ends_at, '[)')
    from public.time_blocks t
    where t.barbershop_id = p_barbershop_id
      and (t.staff_id = p_staff_id or t.staff_id is null)
      and tstzrange(t.starts_at, t.ends_at, '[)') && p_window
  ) busy;
$$;

-- -----------------------------------------------------------------------------
-- Horas de inicio disponibles de un barbero en una fecha para una duración dada.
-- -----------------------------------------------------------------------------
create or replace function private.available_starts(
  p_barbershop_id uuid,
  p_staff_id uuid,
  p_date date,
  p_duration_min integer,
  p_exclude_booking_id uuid default null,
  p_enforce_notice boolean default true
)
returns setof timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v_shop       public.barbershops%rowtype;
  v_work       tstzmultirange;
  v_busy       tstzmultirange;
  v_free       tstzmultirange;
  v_duration   interval := make_interval(mins => p_duration_min);
  v_buffer     interval;
  v_step       interval;
  v_earliest   timestamptz;
begin
  select * into v_shop from public.barbershops where id = p_barbershop_id;
  if not found then
    return;
  end if;

  v_buffer := make_interval(mins => v_shop.buffer_min);
  v_step := make_interval(mins => v_shop.slot_interval_min);
  v_earliest := case when p_enforce_notice
                     then now() + make_interval(mins => v_shop.min_notice_min)
                     else '-infinity'::timestamptz end;

  v_work := private.working_ranges(p_barbershop_id, p_staff_id, p_date, v_shop.timezone);
  if isempty(v_work) then
    return;
  end if;

  -- Ventana amplia para incluir reservas que empiezan antes y terminan dentro del día.
  v_busy := private.busy_ranges(
    p_barbershop_id, p_staff_id,
    tstzrange(lower(range_merge(v_work)) - interval '1 day', upper(range_merge(v_work)) + interval '1 day'),
    p_exclude_booking_id
  );
  v_free := v_work - v_busy;

  return query
    select c.s
    from (
      select generate_series(lower(w), upper(w) - v_duration, v_step) as s
      from unnest(v_work) as w
    ) c
    where tstzrange(c.s, c.s + v_duration, '[)') <@ v_free         -- el servicio completo cabe
      and not (tstzrange(c.s, c.s + v_duration + v_buffer, '[)') && v_busy)  -- y su margen no pisa otra cita
      and c.s >= v_earliest                                          -- antelación mínima
    order by c.s;
end;
$$;

-- ¿Un rango arbitrario está libre? (para reservas manuales fuera de la cuadrícula)
create or replace function private.is_range_free(
  p_barbershop_id uuid,
  p_staff_id uuid,
  p_starts_at timestamptz,
  p_duration_min integer,
  p_check_working_hours boolean,
  p_exclude_booking_id uuid default null
)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_shop    public.barbershops%rowtype;
  v_range   tstzrange;
  v_padded  tstzrange;
  v_busy    tstzmultirange;
  v_date    date;
begin
  select * into v_shop from public.barbershops where id = p_barbershop_id;
  v_range := tstzrange(p_starts_at, p_starts_at + make_interval(mins => p_duration_min), '[)');
  v_padded := tstzrange(p_starts_at, upper(v_range) + make_interval(mins => v_shop.buffer_min), '[)');
  v_busy := private.busy_ranges(
    p_barbershop_id, p_staff_id,
    tstzrange(p_starts_at - interval '1 day', upper(v_padded) + interval '1 day'),
    p_exclude_booking_id
  );

  if v_padded && v_busy then
    return false;
  end if;

  if p_check_working_hours then
    v_date := (p_starts_at at time zone v_shop.timezone)::date;
    return v_range <@ private.working_ranges(p_barbershop_id, p_staff_id, v_date, v_shop.timezone);
  end if;

  return true;
end;
$$;

-- =============================================================================
-- API PÚBLICA (rol anon): solo devuelve lo necesario para reservar.
-- =============================================================================

-- Información pública de la barbería, servicios, barberos y horario de atención.
create or replace function public.get_public_barbershop(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shop public.barbershops%rowtype;
begin
  select * into v_shop from public.barbershops
  where slug = lower(btrim(p_slug)) and is_active;
  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_shop.id,
    'slug', v_shop.slug,
    'name', v_shop.name,
    'description', v_shop.description,
    'logo_url', v_shop.logo_url,
    'address', v_shop.address,
    'city', v_shop.city,
    'phone', v_shop.phone,
    'whatsapp_phone', v_shop.whatsapp_phone,
    'instagram_url', v_shop.instagram_url,
    'timezone', v_shop.timezone,
    'currency', v_shop.currency,
    'locale', v_shop.locale,
    'max_days_ahead', v_shop.max_days_ahead,
    'allow_customer_cancellation', v_shop.allow_customer_cancellation,
    'cancellation_min_notice_min', v_shop.cancellation_min_notice_min,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'description', s.description,
        'price', s.price, 'duration_min', s.duration_min
      ) order by s.sort_order, s.name)
      from public.services s
      where s.barbershop_id = v_shop.id and s.is_active and s.archived_at is null
        and exists (
          select 1 from public.staff_services ss
          join public.staff st on st.id = ss.staff_id
          where ss.service_id = s.id and st.is_active
        )
    ), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', st.id, 'display_name', st.display_name, 'photo_url', st.photo_url,
        'service_ids', coalesce((
          select jsonb_agg(ss.service_id) from public.staff_services ss where ss.staff_id = st.id
        ), '[]'::jsonb)
      ) order by st.sort_order, st.display_name)
      from public.staff st
      where st.barbershop_id = v_shop.id and st.is_active
    ), '[]'::jsonb),
    -- Horario semanal de atención (unión de los horarios de los barberos activos).
    'opening_hours', coalesce((
      select jsonb_agg(jsonb_build_object(
        'weekday', d.weekday,
        'start_time', to_char(lower(d.r), 'HH24:MI'),
        'end_time', to_char(upper(d.r), 'HH24:MI')
      ) order by d.weekday, lower(d.r))
      from (
        select w.weekday,
               unnest(range_agg(tsrange(date '2000-01-01' + w.start_time, date '2000-01-01' + w.end_time, '[)'))) as r
        from public.working_hours w
        join public.staff st on st.id = w.staff_id and st.is_active
        where w.barbershop_id = v_shop.id
        group by w.weekday
      ) d
    ), '[]'::jsonb)
  );
end;
$$;

-- Barbería activa por slug (falla con barbershop_not_found).
create or replace function private.require_public_shop(p_slug text)
returns public.barbershops
language plpgsql
stable
set search_path = ''
as $$
declare
  v_shop public.barbershops%rowtype;
begin
  select * into v_shop from public.barbershops where slug = lower(btrim(p_slug)) and is_active;
  if not found then
    perform private.fail('barbershop_not_found', 'PT404');
  end if;
  return v_shop;
end;
$$;

-- Servicio activo de esa barbería (falla con service_not_found).
create or replace function private.require_active_service(p_barbershop_id uuid, p_service_id uuid)
returns public.services
language plpgsql
stable
set search_path = ''
as $$
declare
  v_service public.services%rowtype;
begin
  select * into v_service from public.services
  where id = p_service_id and barbershop_id = p_barbershop_id and is_active and archived_at is null;
  if not found then
    perform private.fail('service_not_found', 'PT404');
  end if;
  return v_service;
end;
$$;

-- Horas disponibles para un servicio en una fecha (fecha local de la barbería).
-- Si p_staff_id es NULL devuelve la unión de todos los barberos ("cualquiera").
create or replace function public.get_available_slots(
  p_slug text,
  p_service_id uuid,
  p_date date,
  p_staff_id uuid default null
)
returns table (starts_at timestamptz, ends_at timestamptz, staff_ids uuid[])
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shop public.barbershops%rowtype;
  v_service public.services%rowtype;
  v_today date;
begin
  v_shop := private.require_public_shop(p_slug);
  v_service := private.require_active_service(v_shop.id, p_service_id);
  v_today := private.local_today(v_shop.timezone);
  if p_date < v_today or p_date > v_today + v_shop.max_days_ahead then
    return;
  end if;

  return query
    select a.s, a.s + make_interval(mins => v_service.duration_min),
           array_agg(st.id order by st.sort_order, st.display_name)
    from public.staff st
    join public.staff_services ss on ss.staff_id = st.id and ss.service_id = v_service.id
    cross join lateral private.available_starts(v_shop.id, st.id, p_date, v_service.duration_min) as a(s)
    where st.barbershop_id = v_shop.id
      and st.is_active
      and (p_staff_id is null or st.id = p_staff_id)
    group by a.s
    order by a.s;
end;
$$;

-- Días con al menos una hora libre en un rango (para el calendario del cliente).
create or replace function public.get_available_dates(
  p_slug text,
  p_service_id uuid,
  p_from date,
  p_to date,
  p_staff_id uuid default null
)
returns setof date
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shop public.barbershops%rowtype;
  v_service public.services%rowtype;
  v_today date;
  v_from date;
  v_to date;
  v_day date;
begin
  v_shop := private.require_public_shop(p_slug);
  v_service := private.require_active_service(v_shop.id, p_service_id);
  v_today := private.local_today(v_shop.timezone);
  v_from := greatest(p_from, v_today);
  v_to := least(p_to, v_today + v_shop.max_days_ahead, v_from + 62);

  v_day := v_from;
  while v_day <= v_to loop
    if exists (
      select 1
      from public.staff st
      join public.staff_services ss on ss.staff_id = st.id and ss.service_id = v_service.id
      cross join lateral private.available_starts(v_shop.id, st.id, v_day, v_service.duration_min) as a(s)
      where st.barbershop_id = v_shop.id and st.is_active
        and (p_staff_id is null or st.id = p_staff_id)
    ) then
      return next v_day;
    end if;
    v_day := v_day + 1;
  end loop;
end;
$$;
