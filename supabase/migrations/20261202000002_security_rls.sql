-- =============================================================================
-- 002 · Seguridad: permisos de tabla y Row Level Security
-- =============================================================================
-- Modelo:
--   anon (público)      → NINGÚN acceso directo a tablas. Solo ejecuta funciones
--                         públicas concretas (ver 003 y 004).
--   authenticated       → acceso a las filas de las barberías de las que es miembro.
--   escrituras de reservas → SOLO mediante funciones RPC que validan disponibilidad.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Funciones auxiliares (SECURITY DEFINER para evitar recursión en RLS)
-- -----------------------------------------------------------------------------
create or replace function private.is_member(p_barbershop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.barbershop_members m
    where m.barbershop_id = p_barbershop_id
      and m.user_id = (select auth.uid())
  );
$$;

-- ¿Es owner/admin de la barbería? (puede cambiar configuración, servicios, horarios)
create or replace function private.is_manager(p_barbershop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.barbershop_members m
    where m.barbershop_id = p_barbershop_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin')
  );
$$;

revoke all on function private.is_member(uuid) from public;
revoke all on function private.is_manager(uuid) from public;
grant execute on function private.is_member(uuid) to authenticated;
grant execute on function private.is_manager(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Permisos de tabla (defensa en profundidad, además de RLS)
-- -----------------------------------------------------------------------------
-- Supabase concede por defecto todo a anon/authenticated en el esquema public.
-- Lo retiramos y concedemos únicamente lo necesario.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;

grant select on public.barbershops to authenticated;
grant select on public.profiles to authenticated;
grant select on public.barbershop_members to authenticated;
grant select, insert, update, delete on public.staff to authenticated;
grant select, insert, update, delete on public.services to authenticated;
grant select, insert, update, delete on public.staff_services to authenticated;
grant select, insert, update, delete on public.working_hours to authenticated;
grant select, insert, update, delete on public.schedule_overrides to authenticated;
grant select, insert, update, delete on public.time_blocks to authenticated;
grant select on public.customers to authenticated;
grant update (full_name, email, notes) on public.customers to authenticated;
grant select on public.bookings to authenticated;
grant update (internal_notes) on public.bookings to authenticated;
grant select on public.booking_events to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
-- notification_outbox y platform_admins: sin acceso para clientes.

-- Columnas que el administrador no puede modificar directamente en su barbería.
grant update (
  name, description, logo_url, address, city, phone, whatsapp_phone, email, instagram_url,
  timezone, slot_interval_min, min_notice_min, max_days_ahead, buffer_min, auto_confirm,
  max_active_bookings_per_phone, allow_customer_cancellation, cancellation_min_notice_min
) on public.barbershops to authenticated;
-- slug, plan, is_active, whatsapp_notifications_enabled: solo superadmin/servidor (futuro).

grant update (full_name, avatar_url) on public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- Activar RLS en TODAS las tablas
-- -----------------------------------------------------------------------------
alter table public.barbershops          enable row level security;
alter table public.profiles             enable row level security;
alter table public.barbershop_members   enable row level security;
alter table public.platform_admins      enable row level security;
alter table public.staff                enable row level security;
alter table public.services             enable row level security;
alter table public.staff_services       enable row level security;
alter table public.working_hours        enable row level security;
alter table public.schedule_overrides   enable row level security;
alter table public.time_blocks          enable row level security;
alter table public.customers            enable row level security;
alter table public.bookings             enable row level security;
alter table public.booking_events       enable row level security;
alter table public.notifications        enable row level security;
alter table public.notification_outbox  enable row level security;

-- -----------------------------------------------------------------------------
-- Políticas
-- -----------------------------------------------------------------------------
-- Barberías
create policy "miembros ven su barbería" on public.barbershops
  for select to authenticated using (private.is_member(id));
create policy "managers editan su barbería" on public.barbershops
  for update to authenticated using (private.is_manager(id)) with check (private.is_manager(id));

-- Perfiles: el propio y los de compañeros de la misma barbería.
create policy "ver perfil propio o de compañeros" on public.profiles
  for select to authenticated using (
    id = (select auth.uid())
    or exists (
      select 1 from public.barbershop_members mine
      join public.barbershop_members theirs on theirs.barbershop_id = mine.barbershop_id
      where mine.user_id = (select auth.uid()) and theirs.user_id = profiles.id
    )
  );
create policy "editar perfil propio" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Miembros
create policy "miembros ven el equipo de su barbería" on public.barbershop_members
  for select to authenticated using (private.is_member(barbershop_id));

-- Tablas de configuración: lectura para miembros, escritura para managers.
do $$
declare
  t text;
begin
  foreach t in array array['staff', 'services', 'staff_services', 'working_hours', 'schedule_overrides']
  loop
    execute format(
      'create policy "miembros leen" on public.%I for select to authenticated using (private.is_member(barbershop_id))', t);
    execute format(
      'create policy "managers insertan" on public.%I for insert to authenticated with check (private.is_manager(barbershop_id))', t);
    execute format(
      'create policy "managers actualizan" on public.%I for update to authenticated using (private.is_manager(barbershop_id)) with check (private.is_manager(barbershop_id))', t);
    execute format(
      'create policy "managers eliminan" on public.%I for delete to authenticated using (private.is_manager(barbershop_id))', t);
  end loop;
end;
$$;

-- Bloqueos de horario: cualquier miembro (incluido el barbero) puede bloquear su agenda.
create policy "miembros leen bloqueos" on public.time_blocks
  for select to authenticated using (private.is_member(barbershop_id));
create policy "miembros crean bloqueos" on public.time_blocks
  for insert to authenticated with check (private.is_member(barbershop_id));
create policy "miembros editan bloqueos" on public.time_blocks
  for update to authenticated
  using (private.is_member(barbershop_id)) with check (private.is_member(barbershop_id));
create policy "miembros eliminan bloqueos" on public.time_blocks
  for delete to authenticated using (private.is_member(barbershop_id));

-- Clientes
create policy "miembros leen clientes" on public.customers
  for select to authenticated using (private.is_member(barbershop_id));
create policy "miembros editan clientes" on public.customers
  for update to authenticated
  using (private.is_member(barbershop_id)) with check (private.is_member(barbershop_id));

-- Reservas (crear/cambiar estado/reprogramar solo vía RPC)
create policy "miembros leen reservas" on public.bookings
  for select to authenticated using (private.is_member(barbershop_id));
create policy "miembros editan notas internas" on public.bookings
  for update to authenticated
  using (private.is_member(barbershop_id)) with check (private.is_member(barbershop_id));

create policy "miembros leen historial" on public.booking_events
  for select to authenticated using (private.is_member(barbershop_id));

-- Notificaciones del panel
create policy "miembros leen notificaciones" on public.notifications
  for select to authenticated using (private.is_member(barbershop_id));
create policy "miembros marcan como leídas" on public.notifications
  for update to authenticated
  using (private.is_member(barbershop_id)) with check (private.is_member(barbershop_id));

-- notification_outbox y platform_admins: RLS activado sin políticas = acceso denegado.
