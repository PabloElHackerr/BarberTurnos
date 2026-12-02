# Seguridad

Cómo se protegen los datos y qué falta antes de salir a producción.

## Pendientes obligatorios antes de producción

| Pendiente | Por qué es obligatorio | Estado |
|---|---|---|
| **Cloudflare Turnstile** en la reserva pública | Sin verificación anti-bots, un script puede llenar la agenda con reservas falsas usando números distintos. El límite por celular (`max_active_bookings_per_phone`) no lo impide. | ❌ Pendiente |
| Límite de peticiones por IP (rate limiting) | Complementa a Turnstile frente a ataques de volumen sobre la reserva y la consulta de disponibilidad. | ❌ Pendiente |
| Usuarios reales del panel | El usuario `admin@barberia.local` del seed es solo local. En la nube el alta se hace desde el panel de Supabase. `seed.sql` nunca se aplica en producción. | ❌ Fase 8 |
| Contraseñas seguras y recuperación | Configurar en Supabase Auth: longitud mínima, plantilla de recuperación y SMTP propio. | ❌ Fase 8 |

### Plan de integración de Cloudflare Turnstile

1. Crear un widget en Cloudflare → Turnstile (modo *Managed*) con los dominios de producción.
2. Variables de entorno:
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: pública; va al navegador.
   - `TURNSTILE_SECRET_KEY`: secreta. **Solo en el servidor**: en Vercel, sin el prefijo `NEXT_PUBLIC_`, y nunca en el repositorio ni en el chat.
3. En el paso de datos de la reserva (`details-step.tsx`), mostrar el widget y enviar su token
   junto con la reserva.
4. En `createBookingAction` (servidor), **antes** de llamar a `create_public_booking`, validar el
   token con `https://challenges.cloudflare.com/turnstile/v0/siteverify`, enviando la clave
   secreta y la IP del cliente. Si falla, se rechaza la reserva sin tocar la base de datos.
5. Agregar el error `captcha_failed` a `bookingErrorMessages` y una prueba de integración con las
   claves de prueba oficiales de Cloudflare (una siempre aprueba y otra siempre falla).
6. Ajustar la cabecera Content-Security-Policy para permitir `challenges.cloudflare.com`.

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
- `src/config/links.test.ts`: el token nunca va en la ruta ni en la consulta de la URL.
- `src/features/auth/redirect.test.ts`: el login no permite redirecciones abiertas.
