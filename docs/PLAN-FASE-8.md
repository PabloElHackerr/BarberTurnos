# Fase 8 · Despliegue a internet

> **Estado: autorizada por el dueño el 2026-12-02. En preparación; nada desplegado todavía.** La Fase 9
> (demostración al barbero) no empieza hasta su aprobación.

**Objetivo:** la app funciona en una URL pública, sin depender de ningún computador.
Vercel (aplicación) + Supabase Cloud (base de datos y acceso) + Cloudflare Turnstile (captcha).

## Orden de trabajo

| # | Tarea | Quién |
|---|---|---|
| 8.1 | Cuentas y planes | Dueño |
| 8.2 | Proyecto de Supabase en `us-east-1`; migraciones con `supabase db push` (nunca `seed.sql`) | Claude, tras `supabase login` del dueño |
| 8.3 | `booking_ticket_secret` en Vault y `BOOKING_TICKET_SECRET` en Vercel, mismo valor | Dueño, con guía |
| 8.4 | Auth: registro cerrado, captcha, contraseña mínima de 10 con letras y números, plantilla de recuperación, URL del sitio y SMTP | Claude prepara, dueño pone las claves |
| 8.5 | Proyecto en Vercel, región `iad1` (junto a la base), variables solo en *Production* | Los dos |
| 8.6 | Regla de límite de peticiones en el firewall de Vercel | Dueño, con guía |
| 8.7 | Usuario real y alta con `supabase/production/alta-barberia.sql` | Dueño, con guía |
| 8.8 | Verificación en producción | Claude |
| 8.9 | Copias de seguridad, monitoreo y cómo volver atrás | Claude |

**No usar `supabase config push`:** subiría los valores locales (`localhost` y la clave de prueba del captcha).

## Terminado cuando, en la URL pública

- Reservar, ver y cancelar "Mi cita" funciona desde un celular con datos móviles y el captcha real.
- Dos reservas simultáneas de la misma hora: solo una queda guardada.
- Entrar, recuperar la contraseña por correo y usar todas las secciones del panel funciona.
- Un visitante no puede leer ninguna tabla privada ni crear reservas sin ticket.
- Cabeceras (CSP, HSTS), límite por conexión y avisos en tiempo real comprobados.
- Las migraciones de la nube coinciden con las del repositorio.
- Se probó restaurar una copia y volver a la versión anterior en Vercel.
- Todo funciona con el PC apagado.

Las pruebas en producción usan una barbería ficticia aparte y se borran al terminar. Las pruebas
destructivas y de carga siguen siendo solo locales.

## Planes (comprobado el 2026-12-02)

| Servicio | Gratis | De pago |
|---|---|---|
| Supabase | Se pausa tras una semana sin actividad; sin copias automáticas | Pro, desde 25 USD/mes: sin pausas y copias diarias de 7 días |
| Vercel | Sus condiciones solo permiten uso personal o no comercial | Pro, 20 USD/mes |
| Cloudflare Turnstile | Suficiente | No hace falta |

El correo incluido en Supabase solo envía 2 mensajes por hora: la recuperación de contraseña necesita SMTP propio.

## Riesgos

- **Cambiar de dirección después** rompe los QR impresos y los enlaces "Mi cita" ya enviados. El dominio se
  decide antes de repartir el enlace.
- **Revisión legal** de la autorización de datos: pendiente; necesaria antes de guardar datos de clientes reales.
- **Límites por IP de Supabase Auth:** el login sale de los servidores de Vercel. Se comprueba en 8.8.
