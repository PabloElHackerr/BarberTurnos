# Fase 8 · Despliegue a internet

> **Estado: 8.1 aprobado el 2026-12-02; 8.2 cerrado el 2026-12-03 ([informe](INFORME-FASE-8.2.md)); 8.3 autorizado (solo pruebas) y en preparación. Nada desplegado.** Cada paso necesita su aprobación. La Fase 9
> (demostración al barbero) no está autorizada.

**Objetivo:** la app funciona en una URL pública, sin depender de ningún computador y con 0 COP al mes:
Netlify Free + Supabase Free + Cloudflare Turnstile. Detalles en [NETLIFY.md](NETLIFY.md).

| # | Paso |
|---|---|
| 8.1 | Adaptar la app a Netlify en la rama `infra-netlify` |
| 8.2 | Proyecto de Supabase de *pruebas*; migraciones con `supabase db push` (nunca `seed.sql`) |
| 8.3 | Sitio de pruebas en Netlify. Comprobar IP falsificada, CSP, captcha y límite de peticiones |
| 8.4 | Una semana midiendo créditos: menos de 200 proyectados al mes |
| 8.5 | PWA, después de comprobar que todo funciona en Netlify |
| 8.6 | Copias cifradas, ensayo de restauración, monitor y vuelta atrás |
| 8.7 | Producción: Supabase, secretos, Auth y alta con `supabase/production/alta-barberia.sql` |

**No usar `supabase config push`:** subiría los valores locales (`localhost` y la clave de prueba del captcha).

## Pendientes obligatorios del 8.3

- Reserva pública completa con ticket firmado contra Supabase de pruebas, y tiempo real.
- Verificar la IP real que entrega Netlify, también con cabeceras falsas.
- Comprobar que actúa el límite general de peticiones.
- Pruebas completas del paquete de Netlify (en el emulador quedaron 6 sin repetir y el límite general se añadió después).
- Verificar el captcha, incluido el rechazado.
- Comprobar que las credenciales locales no se filtran durante el despliegue.

### Cómo se comprobará cada uno

| Comprobación | Método |
|---|---|
| Cabeceras, nonce y secretos en el navegador | `node scripts/verificar-despliegue.mjs URL` |
| Límite general | El mismo script con `--limite` (hasta 900 peticiones; gasta algunos créditos) |
| IP real y falsificación | Reservas desde el PC, con y sin cabeceras falsas, y desde un celular con datos. Se comparan los `ip_hash` guardados: mismo equipo, mismo hash; otra red, otro hash |
| Captcha | Reserva normal a mano; petición sin token, con token inventado y con token repetido |
| Tiempo real | Panel abierto mientras se reserva desde otro dispositivo |

El sitio empieza privado. Para estas pruebas hay que hacerlo accesible un rato, con autorización del dueño.

## Terminado cuando, en la URL pública

- Reservar, ver y cancelar "Mi cita" funciona desde un celular con datos móviles y el captcha real.
- Dos reservas simultáneas de la misma hora: solo una queda guardada.
- Entrar, recuperar la contraseña por correo y usar todas las secciones del panel funciona.
- Un visitante no puede leer ninguna tabla privada ni crear reservas sin ticket.
- Cabeceras (CSP, HSTS), límite por conexión y avisos en tiempo real comprobados.
- Las migraciones de la nube coinciden con las del repositorio.
- Se probó restaurar una copia y volver a la versión anterior.
- Todo funciona con el PC apagado.

Las pruebas usan una barbería ficticia, sin datos reales de clientes. Las destructivas y de carga siguen siendo solo locales.

## Riesgos

- **Sin garantía de servicio:** Netlify Free se puede suspender o cambiar sin aviso, y se pausa al agotar los créditos.
- **Supabase Free** se pausa tras una semana sin actividad y no tiene copias automáticas.
- **Correo:** el incluido en Supabase solo envía 2 mensajes por hora; la recuperación de contraseña necesita SMTP propio.
- **Cambiar de dirección después** rompe los QR impresos y los enlaces "Mi cita" ya enviados. El dominio se
  decide antes de repartir el enlace.
- **Revisión legal** de la autorización de datos: pendiente; necesaria antes de guardar datos de clientes reales.
- **Límites por IP de Supabase Auth:** el login sale de los servidores de Netlify. Se comprueba en 8.3.
