-- =============================================================================
-- 005 · Funciones y vistas del panel administrativo
-- =============================================================================
-- No modifica nada de las migraciones anteriores. Todas las funciones verifican
-- explícitamente la pertenencia/rol del usuario en la barbería.
-- =============================================================================

create or replace function private.require_manager(p_barbershop_id uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.barbershop_members
    where barbershop_id = p_barbershop_id and user_id = auth.uid() and role in ('owner', 'admin')
  ) then
    perform private.fail('forbidden', 'PT403');
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Horario semanal: reemplaza todos los tramos de un barbero en UNA transacción.
-- p_hours: [{"weekday":1,"start_time":"09:00","end_time":"13:00"}, …]
-- -----------------------------------------------------------------------------
create or replace function public.admin_set_weekly_hours(p_staff_id uuid, p_hours jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_shop_id uuid;
  v_count integer;
begin
  select barbershop_id into v_shop_id from public.staff where id = p_staff_id;
  if v_shop_id is null then
    perform private.fail('staff_not_found', 'PT404');
  end if;
  perform private.require_manager(v_shop_id);

  if jsonb_typeof(p_hours) is distinct from 'array' or jsonb_array_length(p_hours) > 50 then
    perform private.fail('invalid_hours');
  end if;

  delete from public.working_hours where staff_id = p_staff_id;

  begin
    insert into public.working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
    select v_shop_id, p_staff_id, (h ->> 'weekday')::smallint, (h ->> 'start_time')::time, (h ->> 'end_time')::time
    from jsonb_array_elements(p_hours) h;
  exception
    when exclusion_violation then
      perform private.fail('overlapping_hours', 'PT409');
    when check_violation or invalid_datetime_format or invalid_text_representation or not_null_violation then
      perform private.fail('invalid_hours');
  end;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Crear servicio y asignarlo a todos los barberos activos (atómico).
-- -----------------------------------------------------------------------------
create or replace function public.admin_create_service(
  p_barbershop_id uuid,
  p_name text,
  p_description text,
  p_price numeric,
  p_duration_min integer,
  p_is_active boolean default true
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_manager(p_barbershop_id);

  insert into public.services (barbershop_id, name, description, price, duration_min, is_active, sort_order)
  values (
    p_barbershop_id, btrim(p_name), nullif(btrim(coalesce(p_description, '')), ''), p_price, p_duration_min,
    p_is_active,
    coalesce((select max(sort_order) + 1 from public.services where barbershop_id = p_barbershop_id), 0)
  )
  returning id into v_id;

  insert into public.staff_services (barbershop_id, staff_id, service_id)
  select p_barbershop_id, st.id, v_id
  from public.staff st
  where st.barbershop_id = p_barbershop_id and st.is_active;

  return v_id;
exception
  when check_violation then
    perform private.fail('invalid_service');
    return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Nuevo enlace privado para el cliente (invalida el anterior).
-- Útil para reservas manuales o si el cliente perdió su enlace.
-- -----------------------------------------------------------------------------
create or replace function public.admin_regenerate_booking_link(p_booking_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_token text := private.generate_token();
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    perform private.fail('booking_not_found', 'PT404');
  end if;
  perform private.require_member(v_booking.barbershop_id);

  if v_booking.status not in ('pending', 'confirmed') then
    perform private.fail('booking_not_active', 'PT409');
  end if;

  update public.bookings set cancel_token_hash = private.hash_token(v_token) where id = p_booking_id
  returning * into v_booking;
  perform private.log_booking_event(v_booking, 'link_regenerated', 'staff');
  return v_token;
end;
$$;

-- -----------------------------------------------------------------------------
-- Indicadores del dashboard calculados en la zona horaria de la barbería.
-- -----------------------------------------------------------------------------
create or replace function public.admin_dashboard_stats(p_barbershop_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_today date;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_month_start timestamptz;
  v_month_end timestamptz;
begin
  perform private.require_member(p_barbershop_id);
  select timezone into v_tz from public.barbershops where id = p_barbershop_id;

  v_today := private.local_today(v_tz);
  v_day_start := private.local_to_instant(v_today, '00:00', v_tz);
  v_day_end := private.local_to_instant(v_today + 1, '00:00', v_tz);
  v_month_start := private.local_to_instant(date_trunc('month', v_today)::date, '00:00', v_tz);
  v_month_end := private.local_to_instant((date_trunc('month', v_today) + interval '1 month')::date, '00:00', v_tz);

  return (
    select jsonb_build_object(
      'today_total', count(*) filter (where starts_at >= v_day_start and starts_at < v_day_end
                                        and status in ('pending', 'confirmed', 'completed')),
      'today_pending', count(*) filter (where starts_at >= v_day_start and starts_at < v_day_end
                                          and status in ('pending', 'confirmed') and starts_at >= now()),
      'upcoming', count(*) filter (where starts_at >= now() and status in ('pending', 'confirmed')),
      'month_completed', count(*) filter (where starts_at >= v_month_start and starts_at < v_month_end
                                            and status = 'completed'),
      'month_cancelled', count(*) filter (where starts_at >= v_month_start and starts_at < v_month_end
                                            and status = 'cancelled'),
      'month_no_show', count(*) filter (where starts_at >= v_month_start and starts_at < v_month_end
                                          and status = 'no_show'),
      'month_revenue_completed', coalesce(sum(price) filter (where starts_at >= v_month_start
                                          and starts_at < v_month_end and status = 'completed'), 0),
      'month_revenue_projected', coalesce(sum(price) filter (where starts_at >= v_month_start
                                          and starts_at < v_month_end
                                          and status in ('pending', 'confirmed', 'completed')), 0),
      'customers', (select count(*) from public.customers where barbershop_id = p_barbershop_id),
      'month_start', v_month_start,
      'timezone', v_tz
    )
    from public.bookings
    where barbershop_id = p_barbershop_id
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Vista de clientes con su historial resumido. security_invoker = true hace que
-- se apliquen las políticas RLS del usuario que consulta.
-- -----------------------------------------------------------------------------
create or replace view public.customer_overview
with (security_invoker = true)
as
select
  c.id,
  c.barbershop_id,
  c.full_name,
  c.phone_e164,
  c.email,
  c.notes,
  c.created_at,
  count(b.id)::integer as total_bookings,
  (count(b.id) filter (where b.status = 'completed'))::integer as completed_bookings,
  (count(b.id) filter (where b.status = 'cancelled'))::integer as cancelled_bookings,
  (count(b.id) filter (where b.status = 'no_show'))::integer as no_show_bookings,
  max(b.starts_at) filter (where b.status = 'completed') as last_visit_at,
  min(b.starts_at) filter (where b.status in ('pending', 'confirmed') and b.starts_at >= now()) as next_booking_at,
  coalesce(sum(b.price) filter (where b.status = 'completed'), 0) as total_spent
from public.customers c
left join public.bookings b on b.customer_id = c.id
group by c.id;

revoke all on public.customer_overview from anon, public;
grant select on public.customer_overview to authenticated;

-- -----------------------------------------------------------------------------
-- Permisos
-- -----------------------------------------------------------------------------
revoke execute on function private.require_manager(uuid) from public, anon, authenticated;
revoke execute on function public.admin_set_weekly_hours(uuid, jsonb) from public, anon;
revoke execute on function public.admin_create_service(uuid, text, text, numeric, integer, boolean) from public, anon;
revoke execute on function public.admin_regenerate_booking_link(uuid) from public, anon;
revoke execute on function public.admin_dashboard_stats(uuid) from public, anon;

grant execute on function public.admin_set_weekly_hours(uuid, jsonb) to authenticated;
grant execute on function public.admin_create_service(uuid, text, text, numeric, integer, boolean) to authenticated;
grant execute on function public.admin_regenerate_booking_link(uuid) to authenticated;
grant execute on function public.admin_dashboard_stats(uuid) to authenticated;

-- Tiempo real también para bloqueos (el calendario del panel se refresca).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.time_blocks;
  end if;
end;
$$;
