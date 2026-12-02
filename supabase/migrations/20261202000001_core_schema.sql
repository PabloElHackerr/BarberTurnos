-- =============================================================================
-- 001 · Esquema base: extensiones, tipos, tablas, índices y restricciones
-- =============================================================================
-- Principios:
--   * Toda entidad de negocio lleva barbershop_id (multi-tenant).
--   * Las claves foráneas son COMPUESTAS (id, barbershop_id): es imposible, a nivel
--     de base de datos, que una reserva apunte al servicio/barbero/cliente de otra
--     barbería, aunque haya un error en la aplicación.
--   * Las fechas/horas absolutas son timestamptz (UTC). La zona horaria de cada
--     barbería se usa solo para interpretar horarios laborales y mostrar datos.
-- =============================================================================

create extension if not exists btree_gist with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- Esquema para funciones internas (no expuesto por la API REST de Supabase).
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon, service_role;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.member_role as enum ('owner', 'admin', 'staff');
create type public.booking_status as enum ('pending', 'confirmed', 'completed', 'cancelled', 'no_show');
create type public.booking_source as enum ('online', 'manual', 'whatsapp');
create type public.actor_type as enum ('customer', 'staff', 'system');

-- -----------------------------------------------------------------------------
-- Utilidades
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Valida que un texto sea una zona horaria IANA conocida por Postgres.
create or replace function private.is_valid_timezone(tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz);
$$;

-- -----------------------------------------------------------------------------
-- Barberías (tenant)
-- -----------------------------------------------------------------------------
create table public.barbershops (
  id                              uuid primary key default gen_random_uuid(),
  slug                            text not null unique,
  name                            text not null,
  description                     text,
  logo_url                        text,
  address                         text,
  city                            text,
  phone                           text,
  whatsapp_phone                  text,
  email                           text,
  instagram_url                   text,
  timezone                        text not null default 'America/Bogota',
  currency                        char(3) not null default 'COP',
  locale                          text not null default 'es-CO',

  -- Reglas de agenda
  slot_interval_min               integer not null default 15,
  min_notice_min                  integer not null default 60,
  max_days_ahead                  integer not null default 30,
  buffer_min                      integer not null default 0,
  auto_confirm                    boolean not null default true,
  max_active_bookings_per_phone   integer not null default 3,

  -- Política de cancelación del cliente
  allow_customer_cancellation     boolean not null default true,
  cancellation_min_notice_min     integer not null default 120,

  -- Preparado para notificaciones futuras (WhatsApp Business API)
  whatsapp_notifications_enabled  boolean not null default false,

  -- Preparado para SaaS (planes/suscripciones en una fase futura)
  plan                            text not null default 'free',
  is_active                       boolean not null default true,

  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now(),

  constraint barbershops_slug_format
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  constraint barbershops_name_length check (char_length(btrim(name)) between 2 and 120),
  constraint barbershops_timezone_valid check (private.is_valid_timezone(timezone)),
  constraint barbershops_currency_format check (currency ~ '^[A-Z]{3}$'),
  constraint barbershops_slot_interval check (slot_interval_min in (5, 10, 15, 20, 30, 60)),
  constraint barbershops_min_notice check (min_notice_min between 0 and 10080),
  constraint barbershops_max_days check (max_days_ahead between 1 and 365),
  constraint barbershops_buffer check (buffer_min between 0 and 120),
  constraint barbershops_max_active check (max_active_bookings_per_phone between 1 and 50),
  constraint barbershops_cancel_notice check (cancellation_min_notice_min between 0 and 10080)
);

comment on column public.barbershops.cancellation_min_notice_min is
  'Minutos mínimos de antelación con los que el cliente puede cancelar desde su enlace privado.';
comment on column public.barbershops.buffer_min is
  'Minutos de margen que se reservan después de cada cita (limpieza, preparación).';

create trigger barbershops_updated_at before update on public.barbershops
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Usuarios y pertenencia
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- Crea el perfil automáticamente al registrar un usuario en Supabase Auth.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create table public.barbershop_members (
  barbershop_id  uuid not null references public.barbershops (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  role           public.member_role not null default 'staff',
  created_at     timestamptz not null default now(),
  primary key (barbershop_id, user_id)
);

create index barbershop_members_user_idx on public.barbershop_members (user_id);

-- Futuro panel de superadministrador.
create table public.platform_admins (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Barberos / empleados
-- -----------------------------------------------------------------------------
create table public.staff (
  id             uuid primary key default gen_random_uuid(),
  barbershop_id  uuid not null references public.barbershops (id) on delete cascade,
  user_id        uuid references public.profiles (id) on delete set null,
  display_name   text not null,
  photo_url      text,
  bio            text,
  is_active      boolean not null default true,
  sort_order     integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, barbershop_id),
  constraint staff_name_length check (char_length(btrim(display_name)) between 2 and 80)
);

create index staff_barbershop_idx on public.staff (barbershop_id, sort_order);

create trigger staff_updated_at before update on public.staff
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Servicios
-- -----------------------------------------------------------------------------
create table public.services (
  id             uuid primary key default gen_random_uuid(),
  barbershop_id  uuid not null references public.barbershops (id) on delete cascade,
  name           text not null,
  description    text,
  price          numeric(12, 2) not null,
  duration_min   integer not null,
  is_active      boolean not null default true,
  sort_order     integer not null default 0,
  archived_at    timestamptz,  -- "eliminar" = archivar, para conservar el historial
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, barbershop_id),
  constraint services_name_length check (char_length(btrim(name)) between 2 and 80),
  constraint services_price_range check (price >= 0 and price <= 100000000),
  constraint services_duration_range check (duration_min between 5 and 480)
);

create index services_barbershop_idx on public.services (barbershop_id, sort_order)
  where archived_at is null;

create trigger services_updated_at before update on public.services
  for each row execute function private.set_updated_at();

-- Qué servicios presta cada barbero.
create table public.staff_services (
  barbershop_id  uuid not null,
  staff_id       uuid not null,
  service_id     uuid not null,
  primary key (staff_id, service_id),
  foreign key (staff_id, barbershop_id) references public.staff (id, barbershop_id) on delete cascade,
  foreign key (service_id, barbershop_id) references public.services (id, barbershop_id) on delete cascade
);

create index staff_services_service_idx on public.staff_services (service_id);

-- -----------------------------------------------------------------------------
-- Horarios
-- -----------------------------------------------------------------------------
-- Horario semanal recurrente. Varios tramos por día = descansos.
-- Ej.: lunes 09:00-13:00 y 14:00-19:00 → descanso de 13:00 a 14:00.
-- weekday sigue la convención de Postgres: 0 = domingo … 6 = sábado.
create table public.working_hours (
  id             uuid primary key default gen_random_uuid(),
  barbershop_id  uuid not null,
  staff_id       uuid not null,
  weekday        smallint not null,
  start_time     time not null,
  end_time       time not null,
  created_at     timestamptz not null default now(),
  foreign key (staff_id, barbershop_id) references public.staff (id, barbershop_id) on delete cascade,
  constraint working_hours_weekday check (weekday between 0 and 6),
  constraint working_hours_order check (end_time > start_time),
  -- Los tramos de un mismo barbero y día no pueden solaparse.
  constraint working_hours_no_overlap exclude using gist (
    staff_id with =,
    weekday with =,
    tsrange(date '2000-01-01' + start_time, date '2000-01-01' + end_time, '[)') with &&
  )
);

create index working_hours_staff_idx on public.working_hours (staff_id, weekday);

-- Excepciones por fecha: festivos, días libres u horario especial.
--   staff_id NULL  → aplica a toda la barbería.
--   is_closed      → ese día no se atiende.
--   si no está cerrado, las filas de esa fecha REEMPLAZAN el horario semanal.
create table public.schedule_overrides (
  id             uuid primary key default gen_random_uuid(),
  barbershop_id  uuid not null references public.barbershops (id) on delete cascade,
  staff_id       uuid,
  date           date not null,
  is_closed      boolean not null default false,
  start_time     time,
  end_time       time,
  reason         text,
  created_at     timestamptz not null default now(),
  foreign key (staff_id, barbershop_id) references public.staff (id, barbershop_id) on delete cascade,
  constraint schedule_overrides_shape check (
    (is_closed and start_time is null and end_time is null)
    or (not is_closed and start_time is not null and end_time is not null and end_time > start_time)
  )
);

create index schedule_overrides_lookup_idx on public.schedule_overrides (barbershop_id, date);

-- Bloqueos puntuales: "el jueves de 14:00 a 16:00 tengo cita médica".
--   staff_id NULL → bloquea a toda la barbería.
create table public.time_blocks (
  id             uuid primary key default gen_random_uuid(),
  barbershop_id  uuid not null references public.barbershops (id) on delete cascade,
  staff_id       uuid,
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  reason         text,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  foreign key (staff_id, barbershop_id) references public.staff (id, barbershop_id) on delete cascade,
  constraint time_blocks_order check (ends_at > starts_at),
  constraint time_blocks_max_length check (ends_at - starts_at <= interval '366 days')
);

create index time_blocks_range_idx on public.time_blocks
  using gist (barbershop_id, tstzrange(starts_at, ends_at, '[)'));

-- -----------------------------------------------------------------------------
-- Clientes
-- -----------------------------------------------------------------------------
-- El teléfono en formato E.164 identifica al cliente DENTRO de cada barbería.
create table public.customers (
  id             uuid primary key default gen_random_uuid(),
  barbershop_id  uuid not null references public.barbershops (id) on delete cascade,
  full_name      text not null,
  phone_e164     text not null,
  email          text,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, barbershop_id),
  constraint customers_phone_unique unique (barbershop_id, phone_e164),
  constraint customers_phone_format check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  constraint customers_name_length check (char_length(btrim(full_name)) between 2 and 120),
  constraint customers_email_format check (
    email is null or (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
  )
);

create index customers_name_search_idx on public.customers (barbershop_id, lower(full_name));

create trigger customers_updated_at before update on public.customers
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Reservas
-- -----------------------------------------------------------------------------
create table public.bookings (
  id                  uuid primary key default gen_random_uuid(),
  barbershop_id       uuid not null references public.barbershops (id) on delete cascade,
  code                text not null unique,
  staff_id            uuid not null,
  service_id          uuid not null,
  customer_id         uuid not null,

  starts_at           timestamptz not null,
  ends_at             timestamptz not null,
  -- Fin del tramo ocupado = ends_at + margen (buffer). Es lo que usa la restricción anti-solape.
  blocked_until       timestamptz not null,

  status              public.booking_status not null default 'confirmed',
  source              public.booking_source not null default 'online',

  -- Copia del servicio al momento de reservar: los cambios futuros de precio/duración
  -- no alteran el historial ni los ingresos.
  service_name        text not null,
  price               numeric(12, 2) not null,
  duration_min        integer not null,

  customer_notes      text,
  internal_notes      text,

  -- Enlace privado de cancelación: solo se guarda el hash SHA-256 del token.
  cancel_token_hash   bytea unique,

  confirmed_at        timestamptz,
  completed_at        timestamptz,
  cancelled_at        timestamptz,
  cancelled_by        public.actor_type,
  cancel_reason       text,

  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  foreign key (staff_id, barbershop_id) references public.staff (id, barbershop_id),
  foreign key (service_id, barbershop_id) references public.services (id, barbershop_id),
  foreign key (customer_id, barbershop_id) references public.customers (id, barbershop_id),

  constraint bookings_time_order check (ends_at > starts_at),
  constraint bookings_duration_matches check (ends_at = starts_at + make_interval(mins => duration_min)),
  constraint bookings_blocked_until check (blocked_until >= ends_at),
  constraint bookings_price_range check (price >= 0),
  constraint bookings_duration_range check (duration_min between 5 and 480),
  constraint bookings_notes_length check (
    coalesce(char_length(customer_notes), 0) <= 500 and coalesce(char_length(internal_notes), 0) <= 2000
  ),
  constraint bookings_cancel_consistency check (
    (status = 'cancelled') = (cancelled_at is not null)
  ),

  -- ★ GARANTÍA FINAL CONTRA RESERVAS DUPLICADAS ★
  -- Dos reservas activas del mismo barbero no pueden solaparse, aunque lleguen
  -- en el mismo milisegundo y aunque falle cualquier validación previa.
  -- Las canceladas y "no asistió" no bloquean: su horario se libera solo.
  constraint bookings_no_overlap exclude using gist (
    staff_id with =,
    tstzrange(starts_at, blocked_until, '[)') with &&
  ) where (status in ('pending', 'confirmed'))
);

create index bookings_shop_starts_idx on public.bookings (barbershop_id, starts_at);
create index bookings_shop_status_idx on public.bookings (barbershop_id, status, starts_at);
create index bookings_customer_idx on public.bookings (customer_id, starts_at desc);
create index bookings_staff_starts_idx on public.bookings (staff_id, starts_at);

create trigger bookings_updated_at before update on public.bookings
  for each row execute function private.set_updated_at();

-- Historial de cada reserva (auditoría).
create table public.booking_events (
  id             bigint generated always as identity primary key,
  barbershop_id  uuid not null references public.barbershops (id) on delete cascade,
  booking_id     uuid not null references public.bookings (id) on delete cascade,
  event_type     text not null,
  actor          public.actor_type not null,
  actor_user_id  uuid references public.profiles (id) on delete set null,
  data           jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);

create index booking_events_booking_idx on public.booking_events (booking_id, created_at);

-- -----------------------------------------------------------------------------
-- Notificaciones
-- -----------------------------------------------------------------------------
-- Avisos dentro del panel (nueva reserva, cancelación…).
create table public.notifications (
  id             uuid primary key default gen_random_uuid(),
  barbershop_id  uuid not null references public.barbershops (id) on delete cascade,
  booking_id     uuid references public.bookings (id) on delete cascade,
  type           text not null,
  title          text not null,
  body           text,
  read_at        timestamptz,
  created_at     timestamptz not null default now()
);

create index notifications_shop_idx on public.notifications (barbershop_id, created_at desc);
create index notifications_unread_idx on public.notifications (barbershop_id) where read_at is null;

-- Cola de salida para canales externos (WhatsApp Business API en la fase 2).
-- Solo se encolan mensajes si la barbería tiene el canal activado; un proceso
-- de servidor (con credenciales propias) los enviará. Ningún cliente accede a ella.
create table public.notification_outbox (
  id             uuid primary key default gen_random_uuid(),
  barbershop_id  uuid not null references public.barbershops (id) on delete cascade,
  booking_id     uuid references public.bookings (id) on delete cascade,
  channel        text not null,
  template       text not null,
  recipient      text not null,
  payload        jsonb not null default '{}'::jsonb,
  scheduled_for  timestamptz not null default now(),
  status         text not null default 'pending',
  attempts       integer not null default 0,
  last_error     text,
  sent_at        timestamptz,
  created_at     timestamptz not null default now(),
  constraint notification_outbox_channel check (channel in ('whatsapp', 'email')),
  constraint notification_outbox_status check (status in ('pending', 'sent', 'failed', 'skipped'))
);

create index notification_outbox_due_idx on public.notification_outbox (scheduled_for)
  where status = 'pending';
