-- =============================================================================
-- 006 · Ticket firmado de un solo uso para la reserva pública
-- =============================================================================
-- Problema: create_public_booking se podía llamar directamente contra la API de
-- Supabase con la clave pública, saltándose cualquier captcha puesto en Next.js.
--
-- Solución: la reserva pública exige un ticket que solo el servidor de la app
-- puede firmar (después de validar Turnstile). La base verifica la firma con un
-- secreto guardado en Vault. Ese secreto NO da acceso a ningún dato.
--
--   v1.<slug>.<emitido, epoch s>.<id único, 32 hex>.<hash de IP, 64 hex>.<firma, 64 hex>
--   firma = HMAC-SHA256(todo lo anterior a la firma, sin el último punto)
--
-- La lógica de disponibilidad y concurrencia NO cambia: la nueva función envuelve
-- a create_public_booking, que deja de ser ejecutable por anon y authenticated.
--
-- El secreto no está en las migraciones. Local: scripts/sync-local-secrets.mjs.
-- Nombre en Vault: booking_ticket_secret. Si falta, se rechaza toda reserva pública.
-- =============================================================================

create table private.used_booking_tickets (
  ticket_id     text primary key,
  barbershop_id uuid not null references public.barbershops (id) on delete cascade,
  ip_hash       text not null,
  used_at       timestamptz not null default now()
);
create index used_booking_tickets_used_at_idx on private.used_booking_tickets (used_at);
create index used_booking_tickets_ip_idx on private.used_booking_tickets (barbershop_id, ip_hash, used_at);

comment on table private.used_booking_tickets is
  'Tickets de reserva ya consumidos. Guarda un HMAC de la IP, nunca la IP.';

alter table private.used_booking_tickets enable row level security;
revoke all on private.used_booking_tickets from public, anon, authenticated;

-- Verifica el ticket y lo marca como usado. Si la reserva falla después, la
-- transacción revierte el consumo y el cliente puede reintentar con otra hora.
create or replace function private.consume_booking_ticket(p_ticket text, p_shop public.barbershops)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_secret text;
  v_parts text[];
  v_signed text;
  v_expected text;
  v_issued_at timestamptz;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets where name = 'booking_ticket_secret';
  if v_secret is null or char_length(v_secret) < 32 then
    perform private.fail('tickets_not_configured', 'PT503');
  end if;

  if p_ticket is null
     or p_ticket !~ '^v1\.[a-z0-9-]{1,60}\.[0-9]{10}\.[0-9a-f]{32}\.[0-9a-f]{64}\.[0-9a-f]{64}$' then
    perform private.fail('ticket_invalid', 'PT403');
  end if;

  v_parts := string_to_array(p_ticket, '.');
  v_signed := array_to_string(v_parts[1:5], '.');
  v_expected := encode(extensions.hmac(v_signed, v_secret, 'sha256'), 'hex');

  -- Se comparan resúmenes para no filtrar por tiempo cuántos caracteres coinciden.
  if extensions.digest(v_parts[6], 'sha256') <> extensions.digest(v_expected, 'sha256') then
    perform private.fail('ticket_invalid', 'PT403');
  end if;

  if v_parts[2] <> p_shop.slug then
    perform private.fail('ticket_invalid', 'PT403');
  end if;

  -- Vigencia medida con el reloj de la base; 60 s de tolerancia con el del servidor.
  v_issued_at := to_timestamp(v_parts[3]::bigint);
  if v_issued_at > now() + interval '60 seconds' then
    perform private.fail('ticket_invalid', 'PT403');
  end if;
  if v_issued_at < now() - interval '10 minutes' then
    perform private.fail('ticket_expired', 'PT403');
  end if;

  -- Dos usos simultáneos: el segundo espera al primero y falla si aquel confirmó.
  begin
    insert into private.used_booking_tickets (ticket_id, barbershop_id, ip_hash)
    values (v_parts[4], p_shop.id, v_parts[5]);
  exception
    when unique_violation then
      perform private.fail('ticket_used', 'PT409');
  end;
end;
$$;

-- Limpieza oportunista, por lotes y sin esperar a otras transacciones.
-- 2 horas superan con holgura la vigencia del ticket (10 min).
create or replace function private.purge_used_booking_tickets()
returns void
language sql
volatile
set search_path = ''
as $$
  delete from private.used_booking_tickets
  where ticket_id in (
    select ticket_id from private.used_booking_tickets
    where used_at < now() - interval '2 hours'
    order by used_at
    limit 200
    for update skip locked
  );
$$;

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

  v_result := public.create_public_booking(
    p_slug, p_service_id, p_starts_at, p_customer_name, p_customer_phone,
    p_customer_email, p_customer_notes, p_staff_id
  );

  perform private.purge_used_booking_tickets();
  return v_result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Permisos
-- -----------------------------------------------------------------------------
revoke execute on function public.create_public_booking(text, uuid, timestamptz, text, text, text, text, uuid)
  from public, anon, authenticated;

revoke execute on function private.consume_booking_ticket(text, public.barbershops) from public, anon, authenticated;
revoke execute on function private.purge_used_booking_tickets() from public, anon, authenticated;
revoke execute on function public.create_booking_with_ticket(text, text, uuid, timestamptz, text, text, text, text, uuid)
  from public, anon, authenticated;
-- La página pública siempre actúa como anon, aunque el visitante tenga sesión del panel.
grant execute on function public.create_booking_with_ticket(text, text, uuid, timestamptz, text, text, text, text, uuid)
  to anon;
