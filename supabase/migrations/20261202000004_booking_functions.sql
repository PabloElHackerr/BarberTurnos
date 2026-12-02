-- =============================================================================
-- 004 · Reservas: creación, cancelación, reprogramación y cambios de estado
-- =============================================================================
-- Estrategia anti-duplicados (de más débil a más fuerte):
--   1. La UI solo muestra horas libres (no es una garantía).
--   2. Estas funciones vuelven a validar la disponibilidad en el servidor.
--   3. pg_advisory_xact_lock por barbero: las reservas del mismo barbero se
--      procesan de una en una dentro de la transacción.
--   4. La restricción EXCLUDE bookings_no_overlap: Postgres rechaza cualquier
--      solape aunque todo lo anterior fallara.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Utilidades internas
-- -----------------------------------------------------------------------------
create or replace function private.lock_staff_schedule(p_staff_id uuid)
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('booking-staff:' || p_staff_id::text, 0));
$$;

-- Código corto legible: K7F2-9QXM (sin caracteres ambiguos como 0/O, 1/I/L).
create or replace function private.generate_booking_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
begin
  loop
    v_bytes := extensions.gen_random_bytes(8);
    v_code := '';
    for i in 0..7 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 31) + 1, 1);
    end loop;
    v_code := substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4);
    exit when not exists (select 1 from public.bookings where code = v_code);
  end loop;
  return v_code;
end;
$$;

-- Token secreto de 256 bits en base64url. Solo se devuelve una vez; se guarda su hash.
create or replace function private.generate_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
$$;

create or replace function private.hash_token(p_token text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select extensions.digest(convert_to(p_token, 'UTF8'), 'sha256');
$$;

create or replace function private.log_booking_event(
  p_booking public.bookings,
  p_event_type text,
  p_actor public.actor_type,
  p_data jsonb default '{}'::jsonb
)
returns void
language sql
set search_path = ''
as $$
  insert into public.booking_events (barbershop_id, booking_id, event_type, actor, actor_user_id, data)
  values (p_booking.barbershop_id, p_booking.id, p_event_type, p_actor, auth.uid(), p_data);
$$;

-- Encola mensajes de WhatsApp SOLO si la barbería activó el canal (fase 2).
create or replace function private.enqueue_booking_messages(p_booking public.bookings, p_event text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_shop public.barbershops%rowtype;
  v_phone text;
begin
  select * into v_shop from public.barbershops where id = p_booking.barbershop_id;
  if not v_shop.whatsapp_notifications_enabled then
    return;
  end if;

  select phone_e164 into v_phone from public.customers where id = p_booking.customer_id;

  -- Cualquier recordatorio pendiente de esta reserva deja de ser válido.
  update public.notification_outbox
     set status = 'skipped'
   where booking_id = p_booking.id and template = 'booking_reminder' and status = 'pending';

  insert into public.notification_outbox (barbershop_id, booking_id, channel, template, recipient)
  values (p_booking.barbershop_id, p_booking.id, 'whatsapp', 'booking_' || p_event, v_phone);

  if v_shop.whatsapp_phone is not null then
    insert into public.notification_outbox (barbershop_id, booking_id, channel, template, recipient)
    values (p_booking.barbershop_id, p_booking.id, 'whatsapp', 'staff_booking_' || p_event, v_shop.whatsapp_phone);
  end if;

  if p_event in ('created', 'rescheduled') and p_booking.starts_at - interval '24 hours' > now() then
    insert into public.notification_outbox (barbershop_id, booking_id, channel, template, recipient, scheduled_for)
    values (p_booking.barbershop_id, p_booking.id, 'whatsapp', 'booking_reminder', v_phone,
            p_booking.starts_at - interval '24 hours');
  end if;
end;
$$;

create or replace function private.notify_panel(p_booking public.bookings, p_type text, p_title text)
returns void
language sql
set search_path = ''
as $$
  insert into public.notifications (barbershop_id, booking_id, type, title, body)
  select p_booking.barbershop_id, p_booking.id, p_type, p_title,
         c.full_name || ' · ' || p_booking.service_name || ' · ' ||
         to_char(p_booking.starts_at at time zone s.timezone, 'DD/MM/YYYY HH24:MI')
  from public.customers c, public.barbershops s
  where c.id = p_booking.customer_id and s.id = p_booking.barbershop_id;
$$;

-- Valida y normaliza datos del cliente. El teléfono ya debe venir en E.164
-- (la app lo normaliza con libphonenumber); aquí se revalida el formato.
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
        email = coalesce(excluded.email, c.email)
  returning c.id into v_id;

  return v_id;
end;
$$;

-- Inserta la reserva. Convierte un solape detectado por Postgres en un error de negocio.
create or replace function private.insert_booking(
  p_shop public.barbershops,
  p_staff_id uuid,
  p_service public.services,
  p_customer_id uuid,
  p_starts_at timestamptz,
  p_status public.booking_status,
  p_source public.booking_source,
  p_customer_notes text,
  p_internal_notes text,
  p_cancel_token text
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
      customer_notes, internal_notes, cancel_token_hash,
      confirmed_at, created_by
    ) values (
      p_shop.id, private.generate_booking_code(), p_staff_id, p_service.id, p_customer_id,
      p_starts_at, v_ends_at, v_ends_at + make_interval(mins => p_shop.buffer_min), p_status, p_source,
      p_service.name, p_service.price, p_service.duration_min,
      nullif(btrim(p_customer_notes), ''), nullif(btrim(p_internal_notes), ''),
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

create or replace function private.booking_summary(p_booking public.bookings)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_booking.id,
    'code', p_booking.code,
    'status', p_booking.status,
    'starts_at', p_booking.starts_at,
    'ends_at', p_booking.ends_at,
    'service_name', p_booking.service_name,
    'price', p_booking.price,
    'duration_min', p_booking.duration_min,
    'staff_id', p_booking.staff_id,
    'staff_name', (select display_name from public.staff where id = p_booking.staff_id)
  );
$$;

-- =============================================================================
-- API PÚBLICA
-- =============================================================================

-- Crea una reserva desde la página pública (sin cuenta).
-- Devuelve el resumen + cancel_token (solo esta vez) para el enlace privado.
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

  -- Cliente: se reutiliza por teléfono. El público no puede renombrar un cliente existente.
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
    'online', p_customer_notes, null, v_token
  );

  perform private.log_booking_event(v_booking, 'created', 'customer');
  perform private.notify_panel(v_booking, 'booking_created', 'Nueva reserva');
  perform private.enqueue_booking_messages(v_booking, 'created');

  return private.booking_summary(v_booking) || jsonb_build_object('cancel_token', v_token);
end;
$$;

-- Consulta una reserva con el token privado (página "Mi cita").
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
  v_customer public.customers%rowtype;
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
  select * into v_customer from public.customers where id = v_booking.customer_id;
  v_deadline := v_booking.starts_at - make_interval(mins => v_shop.cancellation_min_notice_min);

  return private.booking_summary(v_booking) || jsonb_build_object(
    'customer_name', v_customer.full_name,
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

-- Cancela una reserva con el token privado. Libera el horario al instante
-- (la restricción anti-solape ignora las reservas canceladas).
create or replace function public.cancel_booking_by_token(p_token text, p_reason text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_shop public.barbershops%rowtype;
begin
  if p_token is null or char_length(p_token) < 40 or char_length(p_token) > 64 then
    perform private.fail('booking_not_found', 'PT404');
  end if;

  select * into v_booking from public.bookings
  where cancel_token_hash = private.hash_token(p_token)
  for update;
  if not found then
    perform private.fail('booking_not_found', 'PT404');
  end if;

  select * into v_shop from public.barbershops where id = v_booking.barbershop_id;

  if not v_shop.allow_customer_cancellation then
    perform private.fail('cancellation_not_allowed', 'PT403');
  end if;
  if v_booking.status = 'completed' then
    perform private.fail('booking_completed', 'PT409');
  end if;
  if v_booking.status = 'cancelled' then
    perform private.fail('booking_already_cancelled', 'PT409');
  end if;
  if v_booking.status <> all (array['pending', 'confirmed']::public.booking_status[]) then
    perform private.fail('booking_not_cancellable', 'PT409');
  end if;
  if now() > v_booking.starts_at - make_interval(mins => v_shop.cancellation_min_notice_min) then
    perform private.fail('cancellation_window_closed', 'PT409');
  end if;

  update public.bookings
     set status = 'cancelled', cancelled_at = now(), cancelled_by = 'customer',
         cancel_reason = nullif(left(btrim(coalesce(p_reason, '')), 500), '')
   where id = v_booking.id
  returning * into v_booking;

  perform private.log_booking_event(v_booking, 'cancelled', 'customer',
    jsonb_build_object('reason', v_booking.cancel_reason));
  perform private.notify_panel(v_booking, 'booking_cancelled', 'Reserva cancelada por el cliente');
  perform private.enqueue_booking_messages(v_booking, 'cancelled');

  return private.booking_summary(v_booking);
end;
$$;

-- =============================================================================
-- API DEL PANEL (rol authenticated + pertenencia a la barbería)
-- =============================================================================
create or replace function private.require_member(p_barbershop_id uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.barbershop_members
    where barbershop_id = p_barbershop_id and user_id = auth.uid()
  ) then
    perform private.fail('forbidden', 'PT403');
  end if;
end;
$$;

-- Reserva manual desde el panel (ej. cliente que llamó o llegó sin cita).
-- p_allow_outside_hours permite agendar fuera del horario/bloqueos, pero
-- NUNCA permite solapar otra reserva activa.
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
    'confirmed', 'manual', null, p_internal_notes, v_token
  );

  perform private.log_booking_event(v_booking, 'created', 'staff',
    jsonb_build_object('outside_hours', p_allow_outside_hours));
  perform private.enqueue_booking_messages(v_booking, 'created');

  return private.booking_summary(v_booking) || jsonb_build_object('cancel_token', v_token);
end;
$$;

-- Reprogramar (nueva hora, y opcionalmente otro barbero o servicio).
-- Liberar el horario viejo y ocupar el nuevo ocurre en la MISMA transacción.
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

-- Cambios de estado con transiciones válidas:
--   pending   → confirmed | cancelled | completed | no_show
--   confirmed → cancelled | completed | no_show
--   no_show   → confirmed | completed   (corregir un error; vuelve a ocupar el horario)
--   completed, cancelled → estados finales
create or replace function public.admin_update_booking_status(
  p_booking_id uuid,
  p_status public.booking_status,
  p_reason text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_from public.booking_status;
  v_allowed boolean;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    perform private.fail('booking_not_found', 'PT404');
  end if;
  perform private.require_member(v_booking.barbershop_id);
  v_from := v_booking.status;

  v_allowed := case v_from
    when 'pending'   then p_status in ('confirmed', 'cancelled', 'completed', 'no_show')
    when 'confirmed' then p_status in ('cancelled', 'completed', 'no_show')
    when 'no_show'   then p_status in ('confirmed', 'completed')
    else false
  end;
  if not v_allowed then
    perform private.fail('invalid_status_transition', 'PT409');
  end if;

  if p_status in ('completed', 'no_show') and v_booking.starts_at > now() then
    perform private.fail('booking_not_started', 'PT409');
  end if;

  if p_status = 'confirmed' then
    perform private.lock_staff_schedule(v_booking.staff_id);
  end if;

  begin
    update public.bookings
       set status = p_status,
           confirmed_at = case when p_status = 'confirmed' then coalesce(confirmed_at, now()) else confirmed_at end,
           completed_at = case when p_status = 'completed' then now() else completed_at end,
           cancelled_at = case when p_status = 'cancelled' then now() else null end,
           cancelled_by = case when p_status = 'cancelled' then 'staff'::public.actor_type else null end,
           cancel_reason = case when p_status = 'cancelled' then nullif(left(btrim(coalesce(p_reason, '')), 500), '') else null end
     where id = v_booking.id
    returning * into v_booking;
  exception
    when exclusion_violation then
      perform private.fail('slot_unavailable', 'PT409');
  end;

  perform private.log_booking_event(v_booking, 'status_changed', 'staff',
    jsonb_build_object('from', v_from, 'to', p_status, 'reason', p_reason));
  if p_status = 'cancelled' then
    perform private.enqueue_booking_messages(v_booking, 'cancelled');
  end if;

  return private.booking_summary(v_booking);
end;
$$;

-- =============================================================================
-- Permisos de ejecución
-- =============================================================================
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

-- Necesarias para evaluar políticas RLS como usuario autenticado.
grant execute on function private.is_member(uuid) to authenticated;
grant execute on function private.is_manager(uuid) to authenticated;
-- Usada por la restricción CHECK de barbershops.timezone al editar la configuración.
grant execute on function private.is_valid_timezone(text) to authenticated;

-- Público (página de reservas) y usuarios autenticados.
grant execute on function public.get_public_barbershop(text) to anon, authenticated;
grant execute on function public.get_available_slots(text, uuid, date, uuid) to anon, authenticated;
grant execute on function public.get_available_dates(text, uuid, date, date, uuid) to anon, authenticated;
grant execute on function public.create_public_booking(text, uuid, timestamptz, text, text, text, text, uuid) to anon, authenticated;
grant execute on function public.get_booking_by_token(text) to anon, authenticated;
grant execute on function public.cancel_booking_by_token(text, text) to anon, authenticated;

-- Solo panel.
grant execute on function public.admin_create_booking(uuid, uuid, timestamptz, text, text, text, uuid, text, boolean) to authenticated;
grant execute on function public.admin_reschedule_booking(uuid, timestamptz, uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_update_booking_status(uuid, public.booking_status, text) to authenticated;

-- =============================================================================
-- Tiempo real para el panel (nuevas reservas y notificaciones; respeta RLS)
-- =============================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.bookings, public.notifications;
  end if;
end;
$$;
