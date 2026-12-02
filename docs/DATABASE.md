# Base de datos

El esquema vive en `supabase/migrations/` y se aplica en orden:

| Migración | Contenido |
|---|---|
| `…0001_core_schema.sql` | Extensiones, tipos, tablas, índices, restricciones (incluida la anti-solape) |
| `…0002_security_rls.sql` | Permisos por tabla y columna, funciones auxiliares y políticas RLS |
| `…0003_availability.sql` | Motor de disponibilidad y API pública de consulta |
| `…0004_booking_functions.sql` | Crear, cancelar, reprogramar y cambiar estado de reservas, permisos de ejecución y realtime |

`supabase/seed.sql` carga una barbería de ejemplo **solo para desarrollo local**.

## Desarrollo local

```bash
npm run db:start      # levanta Supabase en Docker
npm run db:reset      # recrea la base: migraciones + seed
npm run db:test       # pruebas pgTAP (seguridad, disponibilidad, reglas)
npm run test:integration   # concurrencia real vía API (requiere .env.local)
npm run db:types      # regenera src/types/database.ts
```

- Studio local: http://127.0.0.1:54323
- Panel (cuando exista la Fase 5): `admin@barberia.local` / `barberia-local-123`

> Si `npm run db:*` dice *permission denied … docker.sock*, cierra la terminal o ejecuta
> `wsl --shutdown` en Windows y vuelve a abrir VS Code (el usuario debe tomar el grupo `docker`).

## Proyecto en la nube (Fase 8)

1. Crear el proyecto en https://supabase.com/dashboard (región sugerida: `us-east-1` o São Paulo).
2. `npx supabase login` y `npx supabase link --project-ref <ref>`.
3. `npx supabase db push` aplica las migraciones (NO aplica el seed).
4. Crear el usuario administrador en *Authentication → Users → Add user* y vincularlo
   con el SQL de alta de barbería que se entregará en la Fase 8.

## Modelo

```
auth.users 1─1 profiles
profiles  N─M barbershops      (barbershop_members, rol owner/admin/staff)
barbershops 1─N staff, services, customers, bookings, working_hours,
                schedule_overrides, time_blocks, notifications, notification_outbox
staff     N─M services         (staff_services)
customers 1─N bookings 1─N booking_events
```

Las claves foráneas de las tablas hijas son **compuestas** `(id, barbershop_id)`: una reserva
no puede referenciar un servicio, barbero o cliente de otra barbería, ni por error de la app.

## Horarios

| Necesidad | Dónde se configura |
|---|---|
| Horario semanal (con descansos) | `working_hours`: varios tramos por día |
| Festivo / día libre de toda la barbería | `schedule_overrides` con `staff_id = null`, `is_closed = true` |
| Día libre de un barbero | `schedule_overrides` con su `staff_id`, `is_closed = true` |
| Horario especial una fecha | `schedule_overrides` con `is_closed = false` y horas (reemplaza el semanal) |
| Retirar unas horas ("cita médica") | `time_blocks` (con `staff_id` o `null` = toda la barbería) |

Prioridad al calcular un día: cierre de barbería → excepción del barbero → horario especial de la barbería → horario semanal.

## Disponibilidad

```
libre = horario_laboral(día) − (reservas activas + margen) − bloqueos
```

Las horas candidatas se generan cada `slot_interval_min` desde el inicio de cada tramo, y una
hora es válida solo si el servicio **completo** cabe en lo libre, su margen no pisa otra cita y
respeta `min_notice_min` y `max_days_ahead`.

## Protección contra reservas duplicadas

1. La interfaz solo muestra horas libres (ayuda visual, no garantía).
2. `create_public_booking` revalida la hora en el servidor (horario, bloqueos, cuadrícula, antelación).
3. `pg_advisory_xact_lock` por barbero: las reservas del mismo barbero se procesan en fila.
4. **Restricción `bookings_no_overlap`** (`EXCLUDE USING gist`): Postgres rechaza cualquier solape
   de reservas activas del mismo barbero. Es la garantía final.

Un conflicto llega a la app como HTTP **409** con mensaje `slot_unavailable`.

## Errores de negocio

| Código | HTTP | Significado |
|---|---|---|
| `barbershop_not_found` / `service_not_found` / `booking_not_found` / `staff_not_found` | 404 | No existe o no está activo |
| `slot_unavailable` | 409 | La hora ya no está libre |
| `too_soon` / `outside_booking_window` | 400 | Antelación mínima / ventana máxima |
| `too_many_active_bookings` | 429 | Límite de reservas activas por teléfono |
| `invalid_phone` / `invalid_customer_name` / `invalid_email` / `notes_too_long` | 400 | Datos inválidos |
| `cancellation_not_allowed` | 403 | La barbería desactivó la cancelación por el cliente |
| `cancellation_window_closed` | 409 | Fuera del plazo para cancelar |
| `booking_completed` / `booking_already_cancelled` / `booking_not_cancellable` | 409 | Estado no cancelable |
| `invalid_status_transition` / `booking_not_started` / `booking_not_active` | 409 | Cambio de estado inválido |
| `forbidden` | 403 | El usuario no pertenece a esa barbería |

## Cancelación por el cliente

Al reservar se genera un token aleatorio de 256 bits que se entrega **una sola vez** al cliente
(enlace "Mi cita"). En la base solo se guarda su hash SHA-256. Con ese enlace el cliente puede
ver y cancelar su cita sin cuenta, si:

- la barbería tiene `allow_customer_cancellation = true`,
- la reserva está pendiente o confirmada (nunca completada),
- faltan al menos `cancellation_min_notice_min` minutos (por defecto 120).

Cancelar libera el horario de inmediato.
