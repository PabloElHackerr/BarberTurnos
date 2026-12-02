# Base de datos

El esquema vive en `supabase/migrations/` y se aplica en orden:

| Migración | Contenido |
|---|---|
| `…0001_core_schema.sql` | Extensiones, tipos, tablas, índices, restricciones (incluida la anti-solape) |
| `…0002_security_rls.sql` | Permisos por tabla y columna, funciones auxiliares y políticas RLS |
| `…0003_availability.sql` | Motor de disponibilidad y API pública de consulta |
| `…0004_booking_functions.sql` | Crear, cancelar, reprogramar y cambiar estado de reservas, permisos de ejecución y realtime |
| `…0005_admin_panel.sql` | Funciones del panel: horario semanal atómico, alta de servicios, nuevo enlace privado, indicadores y vista de clientes |
| `…0006_booking_tickets.sql` | Ticket firmado de un solo uso para la reserva pública (secreto en Vault) |
| `…0007_booking_rate_limit.sql` | Límite de reservas públicas por conexión y hora |
| `…0008_data_consent.sql` | Textos de autorización de datos y registro de aceptaciones |
| `…0009_schedule_revisions.sql` | Aviso en tiempo real de cambios de agenda, incluidas las eliminaciones |
| `…0010_text_limits.sql` | Longitud máxima de los textos que solo limitaban los formularios |

`supabase/seed.sql` carga una barbería de ejemplo **solo para desarrollo local**.

## Desarrollo local

```bash
npm run db:start      # levanta Supabase en Docker
npm run db:reset      # recrea la base: migraciones + seed
npm run db:test       # pruebas pgTAP (seguridad, disponibilidad, reglas)
npm run test:integration   # API real: concurrencia, panel autenticado (requiere .env.local)
npm run db:types      # regenera src/types/database.ts
```

- Studio local: http://127.0.0.1:54323
- Panel: http://localhost:3000/admin con `admin@barberia.local` / `barberia-local-123` (usuario del seed, solo local)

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
2. `create_booking_with_ticket` (único acceso público) llama a `create_public_booking`, que revalida la hora en el servidor (horario, bloqueos, cuadrícula, antelación).
3. `pg_advisory_xact_lock` por barbero: las reservas del mismo barbero se procesan en fila.
   Los bloqueos (disparador en `time_blocks`) y los días especiales (`admin_set_schedule_override`)
   toman **el mismo candado**: no se confirma una reserva pública dentro de un bloqueo que se está
   guardando, y el aviso al barbero cuenta también la reserva que se estaba guardando.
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
| `forbidden` | 403 | El usuario no pertenece a esa barbería o no tiene el rol necesario |
| `starts_in_past` | 400 | Reprogramar a una fecha u hora pasada (conservar la hora de la cita sí vale) |
| `overlapping_hours` | 409 | Tramos del horario semanal que se cruzan |
| `invalid_hours` / `invalid_service` | 400 | Horario o servicio con datos fuera de rango |
| `ticket_invalid` / `ticket_expired` | 403 | Ticket de reserva alterado, de otra barbería o caducado |
| `ticket_used` | 409 | El ticket ya creó una reserva |
| `tickets_not_configured` | 503 | Falta `booking_ticket_secret` en Vault |
| `rate_limited` | 429 | Demasiadas reservas desde la misma conexión en una hora |
| `consent_outdated` | 409 | Falta aceptar la versión vigente de la autorización |
| `immutable_record` | 403 | Los textos y las aceptaciones no se editan |

## Cancelación por el cliente

Al reservar se genera un token aleatorio de 256 bits que se entrega **una sola vez** al cliente
(enlace "Mi cita"). En la base solo se guarda su hash SHA-256. Con ese enlace el cliente puede
ver y cancelar su cita sin cuenta, si:

- la barbería tiene `allow_customer_cancellation = true`,
- la reserva está pendiente o confirmada (nunca completada),
- faltan al menos `cancellation_min_notice_min` minutos (por defecto 120).

Cancelar libera el horario de inmediato.

## Funciones del panel (migración 005)

Todas son `SECURITY DEFINER` con `search_path = ''`, solo las puede ejecutar el rol
`authenticated` y **verifican la pertenencia o el rol** dentro de la función:

| Función | Quién | Qué hace |
|---|---|---|
| `admin_set_weekly_hours(staff, jsonb)` | dueño / admin | Reemplaza el horario semanal en una sola transacción: si un tramo es inválido o se solapa, no se cambia nada |
| `admin_create_service(...)` | dueño / admin | Crea el servicio y lo asigna a los barberos activos |
| `admin_regenerate_booking_link(booking)` | miembro | Genera un token nuevo para "Mi cita" e invalida el anterior (queda en el historial) |
| `admin_dashboard_stats(shop)` | miembro | Indicadores del día y del mes calculados en la zona horaria de la barbería |

`bookings.customer_name` guarda el nombre escrito al reservar (copia histórica, como el precio). El panel
no puede editarlo, y cambiar la ficha del cliente no lo altera.

Una cita manual se puede **crear** en el pasado (clientes que llegaron sin cita), pero no **reprogramar**
hacia el pasado. Con "Fuera del horario" el barbero puede reservar incluso dentro de un bloqueo propio.

`customer_overview` es una vista con `security_invoker = true`: aplica las políticas RLS de
quien consulta, así que cada usuario solo ve los clientes de su barbería. `anon` no tiene acceso.

Los días especiales se guardan con `admin_set_schedule_override` (dueño o administrador), que reemplaza
el anterior en una sola transacción: si falla, sigue vigente el que había. Los bloqueos se crean con
`admin_create_time_block` (cualquier miembro: un barbero puede bloquear su propia cita médica). Ambas
devuelven cuántas citas quedan afectadas. Eliminarlos usa consultas directas protegidas por RLS. Ninguno de los dos cancela reservas ya hechas: el panel avisa cuántas
quedan afectadas para que el barbero decida.

## Cambios de agenda en tiempo real (migración 009)

Realtime no puede filtrar por barbería los `DELETE`. Cada cambio en `time_blocks`, `schedule_overrides` o
`working_hours` incrementa la fila de su barbería en `schedule_revisions`, y el calendario escucha esa fila.
Solo la leen los miembros y nadie la escribe directamente.

## Límites de texto (migración 010)

`src/lib/limits.ts` y las restricciones de la base comparten valores; `tests/integration/limits.test.ts`
falla si se separan. Las longitudes se cuentan como PostgreSQL: un emoji es un carácter.
