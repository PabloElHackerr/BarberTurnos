-- =============================================================================
-- 009 · Calendario en vivo también al cambiar horarios y quitar bloqueos
-- =============================================================================
-- Realtime no puede filtrar por barbería los DELETE (solo traen la clave primaria),
-- así que quitar un bloqueo o un día especial no llegaba a las demás pantallas.
-- Cada cambio de agenda incrementa una fila por barbería y el panel escucha esa fila.
-- =============================================================================
create table public.schedule_revisions (
  barbershop_id uuid primary key references public.barbershops (id) on delete cascade,
  revision      bigint not null default 1,
  updated_at    timestamptz not null default now()
);

alter table public.schedule_revisions enable row level security;
revoke all on public.schedule_revisions from anon, authenticated;
grant select on public.schedule_revisions to authenticated;
create policy "miembros leen la revisión de su agenda" on public.schedule_revisions
  for select to authenticated using (private.is_member(barbershop_id));

-- security definer: quien cambia la agenda no tiene permiso de escritura sobre esta tabla.
create or replace function private.bump_schedule_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop uuid := case when tg_op = 'DELETE' then old.barbershop_id else new.barbershop_id end;
begin
  -- Si se está borrando la barbería entera ya no existe la fila: no hay nada que avisar.
  insert into public.schedule_revisions (barbershop_id)
  select id from public.barbershops where id = v_shop
  on conflict (barbershop_id) do update
    set revision = public.schedule_revisions.revision + 1, updated_at = now();
  return null;
end;
$$;
revoke execute on function private.bump_schedule_revision() from public, anon, authenticated;

create trigger time_blocks_revision after insert or update or delete on public.time_blocks
  for each row execute function private.bump_schedule_revision();
create trigger schedule_overrides_revision after insert or update or delete on public.schedule_overrides
  for each row execute function private.bump_schedule_revision();
create trigger working_hours_revision after insert or update or delete on public.working_hours
  for each row execute function private.bump_schedule_revision();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.schedule_revisions;
  end if;
end;
$$;
