-- =============================================================================
-- 012 · No se puede reprogramar una cita hacia el pasado
-- =============================================================================
-- Crear una cita manual en el pasado sigue permitido (clientes que llegaron sin cita).
-- =============================================================================

create or replace function public.admin_reschedule_booking(
  p_booking_id uuid,
  p_starts_at timestamptz,
  p_staff_id uuid default null,
  p_service_id uuid default null,
  p_allow_outside_hours boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_old public.bookings%rowtype;
  v_shop public.barbershops%rowtype;
  v_service public.services%rowtype;
  v_staff_id uuid;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    perform private.fail('booking_not_found', 'PT404');
  end if;
  perform private.require_member(v_booking.barbershop_id);
  v_old := v_booking;

  if v_booking.status not in ('pending', 'confirmed') then
    perform private.fail('booking_not_active', 'PT409');
  end if;

  if p_starts_at is null then
    perform private.fail('invalid_start');
  end if;
  -- Conservar la misma hora sí vale: permite cambiar el servicio de una cita ya empezada.
  if p_starts_at < now() and p_starts_at <> v_booking.starts_at then
    perform private.fail('starts_in_past');
  end if;

  select * into v_shop from public.barbershops where id = v_booking.barbershop_id;
  v_staff_id := coalesce(p_staff_id, v_booking.staff_id);

  if not exists (
    select 1 from public.staff where id = v_staff_id and barbershop_id = v_shop.id and is_active
  ) then
    perform private.fail('staff_not_found', 'PT404');
  end if;

  if p_service_id is not null and p_service_id <> v_booking.service_id then
    select * into v_service from public.services
    where id = p_service_id and barbershop_id = v_shop.id and archived_at is null;
    if not found then
      perform private.fail('service_not_found', 'PT404');
    end if;
    v_booking.service_id := v_service.id;
    v_booking.service_name := v_service.name;
    v_booking.price := v_service.price;
    v_booking.duration_min := v_service.duration_min;
  end if;

  perform private.lock_staff_schedule(v_staff_id);

  if not p_allow_outside_hours and not private.is_range_free(
       v_shop.id, v_staff_id, p_starts_at, v_booking.duration_min, true, v_booking.id) then
    perform private.fail('slot_unavailable', 'PT409');
  end if;

  begin
    update public.bookings
       set starts_at = p_starts_at,
           ends_at = p_starts_at + make_interval(mins => v_booking.duration_min),
           blocked_until = p_starts_at + make_interval(mins => v_booking.duration_min + v_shop.buffer_min),
           staff_id = v_staff_id,
           service_id = v_booking.service_id,
           service_name = v_booking.service_name,
           price = v_booking.price,
           duration_min = v_booking.duration_min
     where id = v_booking.id
    returning * into v_booking;
  exception
    when exclusion_violation then
      perform private.fail('slot_unavailable', 'PT409');
  end;

  perform private.log_booking_event(v_booking, 'rescheduled', 'staff', jsonb_build_object(
    'from', jsonb_build_object('starts_at', v_old.starts_at, 'staff_id', v_old.staff_id, 'service_id', v_old.service_id),
    'to', jsonb_build_object('starts_at', v_booking.starts_at, 'staff_id', v_booking.staff_id, 'service_id', v_booking.service_id)
  ));
  perform private.enqueue_booking_messages(v_booking, 'rescheduled');

  return private.booking_summary(v_booking);
end;
$$;
