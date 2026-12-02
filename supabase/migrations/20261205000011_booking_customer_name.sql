-- =============================================================================
-- 011 · Nombre por reserva y ficha del cliente protegida frente al público
-- =============================================================================
--   * Cada cita guarda el nombre escrito al reservar (copia histórica, como el precio).
--   * Una reserva pública no cambia ningún dato de un cliente que ya existe.
-- Las funciones son las de 004 con solo esos cambios.
-- =============================================================================

alter table public.bookings add column customer_name text;

-- Citas existentes: conservan el nombre actual de su cliente, sin alterar updated_at.
alter table public.bookings disable trigger bookings_updated_at;
update public.bookings b set customer_name = c.full_name
from public.customers c where c.id = b.customer_id;
alter table public.bookings enable trigger bookings_updated_at;

alter table public.bookings
  alter column customer_name set not null,
  add constraint bookings_customer_name_length check (char_length(btrim(customer_name)) between 2 and 120);

comment on column public.bookings.customer_name is
  'Nombre escrito al reservar. No cambia si después se edita la ficha del cliente.';

-- Red de seguridad para inserciones que no indican el nombre.
create function private.default_booking_customer_name()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.customer_name is null then
    select full_name into new.customer_name from public.customers where id = new.customer_id;
  end if;
  return new;
end;
$$;
revoke execute on function private.default_booking_customer_name() from public, anon, authenticated;

create trigger bookings_default_customer_name before insert on public.bookings
  for each row execute function private.default_booking_customer_name();

create or replace function private.upsert_customer(
  p_barbershop_id uuid,
  p_full_name text,
  p_phone_e164 text,
  p_email text,
  p_overwrite_name boolean
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  v_phone text := btrim(coalesce(p_phone_e164, ''));
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_id uuid;
begin
  if char_length(v_name) not between 2 and 120 then
    perform private.fail('invalid_customer_name');
  end if;
  if v_phone !~ '^\+[1-9][0-9]{6,14}$' then
    perform private.fail('invalid_phone');
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    perform private.fail('invalid_email');
  end if;

  insert into public.customers as c (barbershop_id, full_name, phone_e164, email)
  values (p_barbershop_id, v_name, v_phone, v_email)
  on conflict (barbershop_id, phone_e164) do update
    set full_name = case when p_overwrite_name then excluded.full_name else c.full_name end,
        email = case when p_overwrite_name then coalesce(excluded.email, c.email) else c.email end
  returning c.id into v_id;

  return v_id;
end;
$$;

drop function private.insert_booking(
  public.barbershops, uuid, public.services, uuid, timestamptz, public.booking_status, public.booking_source, text, text, text);

create function private.insert_booking(
  p_shop public.barbershops,
  p_staff_id uuid,
  p_service public.services,
  p_customer_id uuid,
  p_starts_at timestamptz,
  p_status public.booking_status,
  p_source public.booking_source,
  p_customer_notes text,
  p_internal_notes text,
  p_cancel_token text,
  p_customer_name text
)
returns public.bookings
language plpgsql
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_ends_at timestamptz := p_starts_at + make_interval(mins => p_service.duration_min);
begin
  begin
    insert into public.bookings (
      barbershop_id, code, staff_id, service_id, customer_id,
      starts_at, ends_at, blocked_until, status, source,
      service_name, price, duration_min,
      customer_name, customer_notes, internal_notes, cancel_token_hash,
      confirmed_at, created_by
    ) values (
      p_shop.id, private.generate_booking_code(), p_staff_id, p_service.id, p_customer_id,
      p_starts_at, v_ends_at, v_ends_at + make_interval(mins => p_shop.buffer_min), p_status, p_source,
      p_service.name, p_service.price, p_service.duration_min,
      regexp_replace(btrim(p_customer_name), '\s+', ' ', 'g'), nullif(btrim(p_customer_notes), ''), nullif(btrim(p_internal_notes), ''),
      private.hash_token(p_cancel_token),
      case when p_status = 'confirmed' then now() end, auth.uid()
    )
    returning * into v_booking;
  exception
    when exclusion_violation then
      perform private.fail('slot_unavailable', 'PT409');
  end;

  return v_booking;
end;
$$;

revoke execute on function private.insert_booking(
  public.barbershops, uuid, public.services, uuid, timestamptz, public.booking_status, public.booking_source, text, text, text, text)
  from public, anon, authenticated;

create or replace function private.notify_panel(p_booking public.bookings, p_type text, p_title text)
returns void
language sql
set search_path = ''
as $$
  insert into public.notifications (barbershop_id, booking_id, type, title, body)
  select p_booking.barbershop_id, p_booking.id, p_type, p_title,
         p_booking.customer_name || ' · ' || p_booking.service_name || ' · ' ||
         to_char(p_booking.starts_at at time zone s.timezone, 'DD/MM/YYYY HH24:MI')
  from public.barbershops s
  where s.id = p_booking.barbershop_id;
$$;

create or replace function public.create_public_booking(
  p_slug text,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text default null,
  p_customer_notes text default null,
  p_staff_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_shop public.barbershops%rowtype;
  v_service public.services%rowtype;
  v_local_date date;
  v_today date;
  v_staff_id uuid;
  v_candidate record;
  v_customer_id uuid;
  v_active_count integer;
  v_token text := private.generate_token();
  v_booking public.bookings%rowtype;
begin
  v_shop := private.require_public_shop(p_slug);
  v_service := private.require_active_service(v_shop.id, p_service_id);

  if char_length(coalesce(p_customer_notes, '')) > 500 then
    perform private.fail('notes_too_long');
  end if;

  if p_starts_at is null or p_starts_at < now() + make_interval(mins => v_shop.min_notice_min) then
    perform private.fail('too_soon');
  end if;

  v_local_date := (p_starts_at at time zone v_shop.timezone)::date;
  v_today := private.local_today(v_shop.timezone);
  if v_local_date > v_today + v_shop.max_days_ahead then
    perform private.fail('outside_booking_window');
  end if;

  -- Elegir barbero: el indicado o el primero libre que preste el servicio.
  for v_candidate in
    select st.id
    from public.staff st
    join public.staff_services ss on ss.staff_id = st.id and ss.service_id = v_service.id
    where st.barbershop_id = v_shop.id and st.is_active
      and (p_staff_id is null or st.id = p_staff_id)
    order by st.sort_order, st.display_name
  loop
    -- Serializa las reservas de este barbero hasta el fin de la transacción.
    perform private.lock_staff_schedule(v_candidate.id);

    if exists (
      select 1
      from private.available_starts(v_shop.id, v_candidate.id, v_local_date, v_service.duration_min) a(s)
      where a.s = p_starts_at
    ) then
      v_staff_id := v_candidate.id;
      exit;
    end if;
  end loop;

  if v_staff_id is null then
    perform private.fail('slot_unavailable', 'PT409');
  end if;

  -- Cliente: se reutiliza por teléfono. El público no puede cambiar ningún dato de uno existente.
  v_customer_id := private.upsert_customer(v_shop.id, p_customer_name, p_customer_phone, p_customer_email, false);

  select count(*) into v_active_count
  from public.bookings
  where customer_id = v_customer_id and status in ('pending', 'confirmed') and starts_at > now();
  if v_active_count >= v_shop.max_active_bookings_per_phone then
    perform private.fail('too_many_active_bookings', 'PT429');
  end if;

  v_booking := private.insert_booking(
    v_shop, v_staff_id, v_service, v_customer_id, p_starts_at,
    case when v_shop.auto_confirm then 'confirmed' else 'pending' end::public.booking_status,
    'online', p_customer_notes, null, v_token, p_customer_name
  );

  perform private.log_booking_event(v_booking, 'created', 'customer');
  perform private.notify_panel(v_booking, 'booking_created', 'Nueva reserva');
  perform private.enqueue_booking_messages(v_booking, 'created');

  return private.booking_summary(v_booking) || jsonb_build_object('cancel_token', v_token);
end;
$$;

create or replace function public.admin_create_booking(
  p_barbershop_id uuid,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text default null,
  p_staff_id uuid default null,
  p_internal_notes text default null,
  p_allow_outside_hours boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_shop public.barbershops%rowtype;
  v_service public.services%rowtype;
  v_staff_id uuid;
  v_customer_id uuid;
  v_token text := private.generate_token();
  v_booking public.bookings%rowtype;
begin
  perform private.require_member(p_barbershop_id);
  select * into v_shop from public.barbershops where id = p_barbershop_id;

  select * into v_service from public.services
  where id = p_service_id and barbershop_id = p_barbershop_id and archived_at is null;
  if not found then
    perform private.fail('service_not_found', 'PT404');
  end if;

  select st.id into v_staff_id
  from public.staff st
  where st.barbershop_id = p_barbershop_id and st.is_active
    and (case when p_staff_id is null
              then exists (select 1 from public.staff_services ss
                           where ss.staff_id = st.id and ss.service_id = p_service_id)
              else st.id = p_staff_id end)
  order by st.sort_order
  limit 1;
  if v_staff_id is null then
    perform private.fail('staff_not_found', 'PT404');
  end if;

  if p_starts_at is null then
    perform private.fail('invalid_start');
  end if;

  perform private.lock_staff_schedule(v_staff_id);

  if not p_allow_outside_hours and not private.is_range_free(
       p_barbershop_id, v_staff_id, p_starts_at, v_service.duration_min, true) then
    perform private.fail('slot_unavailable', 'PT409');
  end if;

  v_customer_id := private.upsert_customer(p_barbershop_id, p_customer_name, p_customer_phone, p_customer_email, true);

  v_booking := private.insert_booking(
    v_shop, v_staff_id, v_service, v_customer_id, p_starts_at,
    'confirmed', 'manual', null, p_internal_notes, v_token, p_customer_name
  );

  perform private.log_booking_event(v_booking, 'created', 'staff',
    jsonb_build_object('outside_hours', p_allow_outside_hours));
  perform private.enqueue_booking_messages(v_booking, 'created');

  return private.booking_summary(v_booking) || jsonb_build_object('cancel_token', v_token);
end;
$$;

create or replace function public.get_booking_by_token(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_shop public.barbershops%rowtype;
  v_deadline timestamptz;
begin
  if p_token is null or char_length(p_token) < 40 or char_length(p_token) > 64 then
    return null;
  end if;

  select * into v_booking from public.bookings where cancel_token_hash = private.hash_token(p_token);
  if not found then
    return null;
  end if;

  select * into v_shop from public.barbershops where id = v_booking.barbershop_id;
  v_deadline := v_booking.starts_at - make_interval(mins => v_shop.cancellation_min_notice_min);

  return private.booking_summary(v_booking) || jsonb_build_object(
    'customer_name', v_booking.customer_name,
    'cancelled_at', v_booking.cancelled_at,
    'cancellation_deadline', v_deadline,
    'can_cancel', v_shop.allow_customer_cancellation
                  and v_booking.status in ('pending', 'confirmed')
                  and now() <= v_deadline,
    'barbershop', jsonb_build_object(
      'name', v_shop.name, 'slug', v_shop.slug, 'address', v_shop.address,
      'city', v_shop.city, 'phone', v_shop.phone, 'whatsapp_phone', v_shop.whatsapp_phone,
      'timezone', v_shop.timezone, 'currency', v_shop.currency, 'locale', v_shop.locale,
      'allow_customer_cancellation', v_shop.allow_customer_cancellation,
      'cancellation_min_notice_min', v_shop.cancellation_min_notice_min
    )
  );
end;
$$;
