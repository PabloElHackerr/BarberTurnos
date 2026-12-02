-- =============================================================================
-- 007 · Límite de reservas públicas por conexión (IP) y hora
-- =============================================================================
-- El hash de la IP viaja dentro del ticket firmado (006): el cliente no lo puede
-- cambiar. Solo cuentan las reservas creadas (también las canceladas después);
-- las consultas y los intentos fallidos no. Las reservas manuales no tienen límite.
-- =============================================================================

alter table public.barbershops
  add column max_bookings_per_ip_hour integer not null default 10,
  add constraint barbershops_max_per_ip check (max_bookings_per_ip_hour between 1 and 1000);

comment on column public.barbershops.max_bookings_per_ip_hour is
  'Reservas públicas permitidas por hora desde una misma conexión.';

-- Misma regla que el resto de la configuración: RLS limita la edición a managers.
grant update (max_bookings_per_ip_hour) on public.barbershops to authenticated;

-- Se llama DESPUÉS de registrar el ticket actual, que por eso entra en la cuenta.
create or replace function private.enforce_ip_rate_limit(p_ticket text, p_shop public.barbershops)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_ip_hash text := split_part(p_ticket, '.', 5);
  v_count integer;
begin
  -- Serializa las reservas simultáneas de la misma conexión: sin esto, varias a la
  -- vez no se verían entre sí y superarían el límite.
  perform pg_advisory_xact_lock(hashtextextended('booking-ip:' || p_shop.id::text || v_ip_hash, 0));

  select count(*) into v_count
  from private.used_booking_tickets
  where barbershop_id = p_shop.id and ip_hash = v_ip_hash and used_at > now() - interval '1 hour';

  if v_count > p_shop.max_bookings_per_ip_hour then
    perform private.fail('rate_limited', 'PT429');
  end if;
end;
$$;
revoke execute on function private.enforce_ip_rate_limit(text, public.barbershops) from public, anon, authenticated;

-- Igual que en 006, con la comprobación del límite. create or replace conserva los permisos.
create or replace function public.create_booking_with_ticket(
  p_ticket text,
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
  v_result jsonb;
begin
  v_shop := private.require_public_shop(p_slug);
  perform private.consume_booking_ticket(p_ticket, v_shop);
  perform private.enforce_ip_rate_limit(p_ticket, v_shop);

  v_result := public.create_public_booking(
    p_slug, p_service_id, p_starts_at, p_customer_name, p_customer_phone,
    p_customer_email, p_customer_notes, p_staff_id
  );

  perform private.purge_used_booking_tickets();
  return v_result;
end;
$$;
