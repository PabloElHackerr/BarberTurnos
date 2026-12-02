-- =============================================================================
-- 008 · Autorización de tratamiento de datos personales (Ley 1581 de 2012)
-- =============================================================================
-- La reserva pública exige aceptar el texto vigente. Se guarda qué versión se
-- aceptó y cuándo (reloj de la base). Los registros no se pueden crear, editar ni
-- borrar desde la API.
--
-- ⚠️ El texto es un BORRADOR que debe revisar un abogado antes de producción:
--    docs/legal/autorizacion-datos.md
-- Para cambiarlo NO se edita esta fila: se publica otra versión en una migración
-- nueva, así se conserva exactamente lo que aceptó cada cliente.
-- =============================================================================

create table public.privacy_notices (
  version       text primary key,
  checkbox_text text not null,
  body          text not null,
  published_at  timestamptz not null default now(),
  constraint privacy_notices_version_format check (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(\.[0-9]+)?$')
);
comment on table public.privacy_notices is
  'Textos de autorización publicados. Inmutables. {{barberia}}, {{direccion}} y {{contacto}} se reemplazan al mostrarlos.';

create table public.customer_consents (
  id              uuid primary key default gen_random_uuid(),
  barbershop_id   uuid not null references public.barbershops (id) on delete cascade,
  customer_id     uuid not null,
  booking_id      uuid not null unique references public.bookings (id) on delete cascade,
  notice_version  text not null references public.privacy_notices (version),
  accepted_at     timestamptz not null default now(),
  foreign key (customer_id, barbershop_id) references public.customers (id, barbershop_id)
);
create index customer_consents_customer_idx on public.customer_consents (customer_id, accepted_at desc);
create index customer_consents_shop_idx on public.customer_consents (barbershop_id);

alter table public.privacy_notices enable row level security;
alter table public.customer_consents enable row level security;
revoke all on public.privacy_notices, public.customer_consents from anon, authenticated;

grant select on public.privacy_notices to authenticated;
create policy "usuarios del panel leen los textos" on public.privacy_notices
  for select to authenticated using (true);

grant select on public.customer_consents to authenticated;
create policy "miembros leen autorizaciones" on public.customer_consents
  for select to authenticated using (private.is_member(barbershop_id));

-- Ni siquiera el dueño de la base los altera por accidente.
create or replace function private.reject_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.fail('immutable_record', 'PT403');
  return null;
end;
$$;
revoke execute on function private.reject_update() from public, anon, authenticated;
create trigger privacy_notices_immutable before update or delete on public.privacy_notices
  for each row execute function private.reject_update();
create trigger customer_consents_immutable before update on public.customer_consents
  for each row execute function private.reject_update();

insert into public.privacy_notices (version, checkbox_text, body) values (
'2026-12-02',
'Autorizo a {{barberia}} a tratar mis datos personales para gestionar mi cita, según la política de tratamiento de datos.',
$notice$## Responsable del tratamiento
{{barberia}}, {{direccion}}. Contacto: {{contacto}}.

## Qué datos recogemos
Tu nombre y tu número de celular. Tu correo electrónico, solo si decides darlo. También guardamos los datos de tus citas: servicio, fecha, hora y estado. Para prevenir abusos conservamos durante poco tiempo un identificador cifrado de tu conexión, que no permite conocer tu dirección IP sin una clave secreta.

## Para qué los usamos
- Registrar, confirmar, reprogramar y cancelar tus citas.
- Contactarte sobre esas citas.
- Llevar el historial de atención de la barbería.
- Prevenir reservas falsas y abusos.

No usamos tus datos para publicidad ni los vendemos.

## Quién más los trata
La barbería usa la plataforma BarberTurnos y proveedores de alojamiento, base de datos y seguridad que tratan los datos por encargo suyo. Algunos pueden tener servidores fuera de Colombia.

## Tus derechos
Como titular puedes, de forma gratuita:
- Conocer, actualizar y rectificar tus datos.
- Solicitar prueba de esta autorización.
- Saber qué uso se les ha dado.
- Revocar la autorización o pedir que se eliminen, cuando no exista un deber legal o contractual de conservarlos.
- Presentar quejas ante la Superintendencia de Industria y Comercio.

Para ejercerlos, escribe o llama a la barbería: {{contacto}}. Las consultas se responden en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles.

## Cuánto tiempo los conservamos
Mientras exista la relación con la barbería y durante el tiempo que exijan las normas aplicables.

## Menores de edad
Las reservas para menores de edad las debe hacer su padre, madre o representante legal.

## Normas aplicables
Ley 1581 de 2012 y Decreto 1074 de 2015.$notice$
);

create or replace function private.current_privacy_notice()
returns public.privacy_notices
language sql
stable
set search_path = ''
as $$
  select * from public.privacy_notices
  where published_at <= now()
  order by published_at desc, version desc
  limit 1;
$$;
revoke execute on function private.current_privacy_notice() from public, anon, authenticated;

create or replace function public.get_privacy_notice()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('version', n.version, 'checkbox_text', n.checkbox_text, 'body', n.body)
  from private.current_privacy_notice() n;
$$;

-- La reserva pública exige ahora la versión aceptada. Cambia la firma: se elimina
-- la anterior para que no quede una variante sin consentimiento.
drop function public.create_booking_with_ticket(text, text, uuid, timestamptz, text, text, text, text, uuid);

create function public.create_booking_with_ticket(
  p_ticket text,
  p_consent_version text,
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

  if nullif(btrim(p_consent_version), '') is null then
    perform private.fail('consent_required');
  end if;
  if p_consent_version is distinct from (private.current_privacy_notice()).version then
    perform private.fail('consent_outdated', 'PT409');
  end if;

  perform private.enforce_ip_rate_limit(p_ticket, v_shop);

  v_result := public.create_public_booking(
    p_slug, p_service_id, p_starts_at, p_customer_name, p_customer_phone,
    p_customer_email, p_customer_notes, p_staff_id
  );

  -- Misma transacción: no puede existir una reserva pública sin su autorización.
  insert into public.customer_consents (barbershop_id, customer_id, booking_id, notice_version)
  select b.barbershop_id, b.customer_id, b.id, p_consent_version
  from public.bookings b where b.id = (v_result ->> 'id')::uuid;

  perform private.purge_used_booking_tickets();
  return v_result;
end;
$$;

revoke execute on function public.get_privacy_notice() from public, anon, authenticated;
revoke execute on function public.create_booking_with_ticket(text, text, text, uuid, timestamptz, text, text, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.get_privacy_notice() to anon, authenticated;
grant execute on function public.create_booking_with_ticket(text, text, text, uuid, timestamptz, text, text, text, text, uuid)
  to anon;
