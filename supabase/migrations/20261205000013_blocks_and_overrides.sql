-- =============================================================================
-- 013 · Bloqueos y días especiales sincronizados con las reservas
-- =============================================================================
-- Usan el MISMO candado por barbero que las reservas (private.lock_staff_schedule).
-- Quien llega segundo espera y ve lo que guardó el primero.
-- =============================================================================

-- Candado de todos los barberos, en el mismo orden que create_public_booking ("cualquier
-- barbero"), para que dos operaciones no se esperen mutuamente.
create function private.lock_shop_schedules(p_barbershop_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_staff_id uuid;
begin
  for v_staff_id in
    select id from public.staff where barbershop_id = p_barbershop_id order by sort_order, display_name, id
  loop
    perform private.lock_staff_schedule(v_staff_id);
  end loop;
end;
$$;
revoke execute on function private.lock_shop_schedules(uuid) from public, anon, authenticated;

-- En la tabla, para que ninguna vía de escritura se salte el candado.
create function private.lock_time_block_schedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.staff_id is null then
    perform private.lock_shop_schedules(new.barbershop_id);
  else
    perform private.lock_staff_schedule(new.staff_id);
  end if;
  return new;
end;
$$;
revoke execute on function private.lock_time_block_schedule() from public, anon, authenticated;

create trigger time_blocks_lock_schedule
  before insert or update of barbershop_id, staff_id, starts_at, ends_at on public.time_blocks
  for each row execute function private.lock_time_block_schedule();

-- Crea el bloqueo y cuenta, en la misma transacción y con el candado tomado, las citas
-- activas que quedan dentro. No las cancela: decide el barbero.
create function public.admin_create_time_block(
  p_barbershop_id uuid,
  p_staff_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_reason text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_overlapping integer;
begin
  perform private.require_member(p_barbershop_id);
  if p_staff_id is not null and not exists (
    select 1 from public.staff where id = p_staff_id and barbershop_id = p_barbershop_id
  ) then
    perform private.fail('staff_not_found', 'PT404');
  end if;

  insert into public.time_blocks (barbershop_id, staff_id, starts_at, ends_at, reason, created_by)
  values (p_barbershop_id, p_staff_id, p_starts_at, p_ends_at, nullif(btrim(p_reason), ''), auth.uid())
  returning id into v_id;

  select count(*) into v_overlapping
  from public.bookings
  where barbershop_id = p_barbershop_id
    and (p_staff_id is null or staff_id = p_staff_id)
    and status in ('pending', 'confirmed')
    and starts_at < p_ends_at and ends_at > p_starts_at;

  return jsonb_build_object('id', v_id, 'overlapping', v_overlapping);
end;
$$;
revoke execute on function public.admin_create_time_block(uuid, uuid, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.admin_create_time_block(uuid, uuid, timestamptz, timestamptz, text) to authenticated;

-- Reemplaza el ajuste de toda la barbería para una fecha: o queda el nuevo completo o sigue
-- el anterior. Devuelve cuántas citas activas de ese día quedan fuera del horario.
create function public.admin_set_schedule_override(
  p_barbershop_id uuid,
  p_date date,
  p_is_closed boolean,
  p_start_time time default null,
  p_end_time time default null,
  p_reason text default null
)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_affected integer;
begin
  perform private.require_manager(p_barbershop_id);
  select timezone into v_tz from public.barbershops where id = p_barbershop_id;
  perform private.lock_shop_schedules(p_barbershop_id);

  begin
    delete from public.schedule_overrides
    where barbershop_id = p_barbershop_id and staff_id is null and date = p_date;

    insert into public.schedule_overrides (barbershop_id, date, is_closed, start_time, end_time, reason)
    values (p_barbershop_id, p_date, p_is_closed,
            case when not p_is_closed then p_start_time end,
            case when not p_is_closed then p_end_time end,
            nullif(btrim(p_reason), ''));
  exception
    when check_violation or not_null_violation then
      perform private.fail('invalid_hours');
  end;

  select count(*) into v_affected
  from public.bookings
  where barbershop_id = p_barbershop_id
    and status in ('pending', 'confirmed')
    and starts_at >= private.local_to_instant(p_date, '00:00', v_tz)
    and starts_at < private.local_to_instant(p_date + 1, '00:00', v_tz)
    and (p_is_closed
         or starts_at < private.local_to_instant(p_date, p_start_time, v_tz)
         or ends_at > private.local_to_instant(p_date, p_end_time, v_tz));
  return v_affected;
end;
$$;
revoke execute on function public.admin_set_schedule_override(uuid, date, boolean, time, time, text) from public, anon;
grant execute on function public.admin_set_schedule_override(uuid, date, boolean, time, time, text) to authenticated;
