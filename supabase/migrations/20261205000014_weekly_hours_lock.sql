-- =============================================================================
-- 014 · Horario semanal sincronizado con las reservas y aviso de citas fuera
-- =============================================================================
-- Usa el MISMO candado por barbero que las reservas y los bloqueos (migración 013).
-- =============================================================================

-- En la tabla, para que ninguna vía de escritura se salte el candado.
create function private.lock_working_hours_schedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.lock_staff_schedule(old.staff_id);
    return old;
  end if;
  perform private.lock_staff_schedule(new.staff_id);
  return new;
end;
$$;
revoke execute on function private.lock_working_hours_schedule() from public, anon, authenticated;

create trigger working_hours_lock_schedule
  before insert or update or delete on public.working_hours
  for each row execute function private.lock_working_hours_schedule();

-- Guarda el horario y devuelve cuántas citas futuras activas estaban dentro del anterior y
-- quedan fuera del nuevo. No las cancela: decide el barbero. Los días especiales mandan
-- sobre el semanal, igual que en la disponibilidad (private.working_ranges).
create function public.admin_save_weekly_hours(p_staff_id uuid, p_hours jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_shop_id uuid;
  v_tz text;
  v_inside uuid[];
  v_affected integer;
begin
  select s.barbershop_id, b.timezone into v_shop_id, v_tz
  from public.staff s join public.barbershops b on b.id = s.barbershop_id
  where s.id = p_staff_id;
  if v_shop_id is null then
    perform private.fail('staff_not_found', 'PT404');
  end if;
  perform private.require_manager(v_shop_id);
  perform private.lock_staff_schedule(p_staff_id);

  v_inside := array(
    select id from public.bookings
    where staff_id = p_staff_id and status in ('pending', 'confirmed') and starts_at > now()
      and tstzrange(starts_at, ends_at) <@ private.working_ranges(v_shop_id, p_staff_id, (starts_at at time zone v_tz)::date, v_tz)
  );

  perform public.admin_set_weekly_hours(p_staff_id, p_hours);

  select count(*) into v_affected
  from public.bookings
  where id = any (v_inside)
    and not tstzrange(starts_at, ends_at) <@ private.working_ranges(v_shop_id, p_staff_id, (starts_at at time zone v_tz)::date, v_tz);
  return v_affected;
end;
$$;
revoke execute on function public.admin_save_weekly_hours(uuid, jsonb) from public, anon;
grant execute on function public.admin_save_weekly_hours(uuid, jsonb) to authenticated;
