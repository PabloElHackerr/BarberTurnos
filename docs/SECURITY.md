# Seguridad

Cómo se protegen los datos y qué falta antes de salir a producción.

## Pendientes obligatorios antes de producción

| Pendiente | Por qué es obligatorio | Estado |
|---|---|---|
| **Claves reales de Turnstile** | El captcha ya es obligatorio, pero en local y CI usa las claves de prueba, que aprueban a cualquiera. La app las rechaza en producción. | ❌ Fase 8 |
| **Secreto de tickets en la nube** | Crear `booking_ticket_secret` en Supabase Vault y `BOOKING_TICKET_SECRET` en Vercel con el mismo valor. | ❌ Fase 8 |
| Límite general de peticiones (firewall de Vercel) | El límite por IP de la base cuenta reservas, no consultas de disponibilidad. | ❌ Fase 8 |
| **Revisión legal** de la autorización de datos | El texto es un borrador: [legal/autorizacion-datos.md](legal/autorizacion-datos.md). | ❌ Pendiente |
| Usuarios reales del panel | El usuario `admin@barberia.local` del seed es solo local. En la nube el alta se hace desde el panel de Supabase. `seed.sql` nunca se aplica en producción. | ❌ Fase 8 |
| Contraseñas seguras y recuperación | Configurar en Supabase Auth: longitud mínima, plantilla de recuperación y SMTP propio. | ❌ Fase 8 |

## Reserva pública: captcha, ticket y límite por conexión

`create_public_booking` ya no es ejecutable por `anon` ni `authenticated`. El único camino público es
`create_booking_with_ticket`:

1. El navegador resuelve Turnstile en "Tus datos".
2. El servidor valida el token con Cloudflare. Si falla o no responde (4 s y un reintento con
   `idempotency_key`), se rechaza: **nunca se deja pasar sin captcha**.
3. El servidor firma un ticket HMAC-SHA256 ligado a la barbería y a un hash de la IP. Vale 10 minutos.
4. La base verifica la firma con el secreto de **Supabase Vault**, marca el ticket como usado, exige
   la autorización de datos vigente, aplica el límite por conexión y llama a la función de siempre.
   Todo ocurre en una transacción: si la hora estaba ocupada, el ticket no se gasta.

| Aspecto | Decisión |
|---|---|
| Filtración del secreto de tickets | Permite saltarse el captcha y el límite por IP. No da acceso a ningún dato. No se usa `service_role`. |
| Secreto ausente en Vault | Se rechaza toda reserva pública (`tickets_not_configured`). |
| Token de Turnstile repetido | Cloudflare puede aprobar dos usos casi simultáneos. El id del ticket se deriva del token: solo sale una reserva. |
| IP | Solo se confía en `x-vercel-forwarded-for`. Se guarda un HMAC, nunca la IP, y se borra pasadas 2 horas cuando entra la siguiente reserva. IPv6 se agrupa por /64. |
| Límite | 10 reservas por hora y conexión en cada barbería, ajustable en Configuración. Las manuales no tienen límite. |
| Rotar el secreto | Cambiarlo en Vault y en Vercel, y volver a desplegar. Entre ambos pasos las reservas públicas se rechazan. |

Crear el secreto en la nube (Fase 8): `openssl rand -hex 32`, y guardarlo en Supabase → Vault con el
nombre `booking_ticket_secret` y en Vercel. Nunca en el chat ni en el repositorio.

## Enlaces privados "Mi cita" (revisión de la Fase 5)

| Aspecto | Implementación |
|---|---|
| Generación | 32 bytes aleatorios de `gen_random_bytes` (256 bits) en base64url, generados en la base de datos. |
| Almacenamiento | Solo el hash SHA-256 (`bookings.cancel_token_hash`). El token en claro se devuelve **una única vez**, al crear la reserva. Ni la base, ni los registros, ni el panel lo guardan. |
| Transporte | **Cambio de la Fase 5:** el token va en el fragmento de la URL (`/reservar/<slug>/cita#<token>`). El navegador nunca envía el fragmento al servidor, así que no queda en registros de acceso, en proxies ni en analíticas. La página lo lee en el navegador y lo manda en el **cuerpo** de un POST. |
| Fuga a terceros | Cabeceras `Referrer-Policy: no-referrer`, `Cache-Control: no-store` y `X-Robots-Tag: noindex` en la página. Además, el fragmento nunca viaja en la cabecera Referer. |
| Registros | `logging.serverFunctions = false` en `next.config.ts`: en desarrollo Next imprimía en la terminal los argumentos de las Server Actions, incluidos tokens y datos de clientes. |
| Validación | El formato se valida antes de consultar (`/^[A-Za-z0-9_-]{40,64}$/`) y la reserva debe pertenecer a la barbería de la URL. |
| Reservas manuales | El panel muestra el enlace **una sola vez** para enviarlo al cliente (copiar o WhatsApp). Si se pierde, "Generar enlace nuevo" crea otro e invalida el anterior; queda registrado en el historial de la reserva. |
| Qué expone | Datos de esa cita y el nombre del cliente. Nunca su celular ni su correo, ni datos de otros clientes. |

> Los enlaces con el formato anterior (`/cita/<token>`) dejaron de funcionar. Como la aplicación
> aún no está en producción, no hay clientes afectados.

Limitación conocida: el token queda en el historial del navegador del cliente (es inherente a un
enlace sin cuenta). Por eso solo permite ver y cancelar esa cita, nunca modificar datos.

## Datos personales de los clientes

- `anon` (visitantes) no tiene permisos sobre ninguna tabla. Solo ejecuta las funciones públicas
  de reserva, que nunca devuelven el celular ni el correo de otros clientes.
- Clientes, reservas, historial y notificaciones solo los leen **miembros de la barbería**
  (políticas RLS con `private.is_member`). La vista `customer_overview` usa
  `security_invoker = true`, así que aplica esas mismas políticas.
- El panel verifica en el servidor, en **cada página y cada acción**, la sesión (`getClaims()`,
  que valida la firma del JWT) y la barbería del usuario. El `proxy.ts` solo redirige: no es la
  barrera de seguridad.
- Todas las consultas del panel filtran además por `barbershop_id` del usuario, como segunda capa.
- Un miembro solo puede editar las notas internas de una reserva. El estado, la fecha y el precio
  cambian únicamente con funciones que validan las reglas (permisos por columna; ver pruebas).
- Roles: **dueño/administrador** gestionan servicios, horario semanal, días especiales y
  configuración. **Barbero** (`staff`) ve la agenda, atiende reservas y bloquea su tiempo.

## Reservas simultáneas

Sin cambios respecto a la Fase 3: bloqueo por barbero (`pg_advisory_xact_lock`) + restricción
`EXCLUDE` en la tabla. Las reservas manuales y las reprogramaciones del panel pasan por las mismas
funciones. Prueba de integración: 8 reservas públicas y 4 manuales simultáneas al mismo horario
dan exactamente 1 reserva creada y 11 rechazos `slot_unavailable`.

## Pruebas de seguridad

- `supabase/tests/01_security_rls.test.sql`: aislamiento entre barberías y permisos de `anon`.
- `supabase/tests/03_admin_panel.test.sql`: funciones del panel (roles, aislamiento, atomicidad).
- `tests/integration/admin-panel.test.ts`: con sesión real; datos personales, enlaces, permisos
  por columna y concurrencia mixta.
- `supabase/tests/04_booking_tickets.test.sql` y `tests/integration/booking-ticket.test.ts`: ataques
  directos a la API, ticket alterado, caducado, reutilizado o de otra barbería, y límite por IP.
- `supabase/tests/05_data_consent.test.sql`: autorización obligatoria, inmutable y aislada.
- `src/config/links.test.ts`: el token nunca va en la ruta ni en la consulta de la URL.
- `src/features/auth/redirect.test.ts`: el login no permite redirecciones abiertas.
