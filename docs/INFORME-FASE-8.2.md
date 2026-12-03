# Informe 8.2 · Supabase de pruebas (2026-12-02)

Proyecto `barberturnos-pruebas`, plan Free, Ohio (`us-east-2`), PostgreSQL 17. Solo datos ficticios. La app no está
conectada ni publicada.

**Sin fallos abiertos.** El dueño activó la exigencia de la contraseña actual y decidió no ejecutar en la nube los
3 archivos de pgTAP que tocan el secreto (opción A).

## Migraciones
14 de 14 aplicadas, sin `seed.sql`. Comparación objeto por objeto con la base local: columnas, funciones,
restricciones, índices, triggers, políticas, vista y tiempo real idénticos.

## Políticas y permisos
- RLS activo en 19 de 19 tablas (18 de `public` y 1 de `private`); 39 políticas.
- Visitante (`anon`): ningún permiso sobre tablas; ejecuta 7 funciones públicas.
- Usuario con sesión: los mismos permisos que en local.
- `service_role`: 97 permisos menos que en local, porque la exposición automática está desactivada. La app no lo usa.
- Avisos de Supabase: 23 de nivel *WARN* por funciones `security definer`. Es el diseño: validan cada petición.

## Pruebas

| Prueba | Resultado |
|---|---|
| pgTAP en la nube, 8 de 11 archivos | 158 de 158 |
| pgTAP, archivos 02, 04 y 05 | **No ejecutados** (89 pruebas) |
| Ataques por la API, con 3 usuarios reales de Auth | 26 de 27; el fallo se corrigió y se repitió |
| Registro abierto y acceso anónimo | Rechazados |

Los ataques incluyen: leer 15 tablas, 34 intentos de escritura y 10 funciones del panel contra la otra barbería, con
el dueño y con el barbero; escalada de permisos; límites del barbero en su barbería; visitante; y tickets falsos.
Los datos de la barbería atacada quedaron idénticos.

**Rollback:** los 11 archivos usan `begin` y `rollback`. En local, una prueba rota a propósito y otra sin `rollback`
no dejaron residuos. En la nube, el contenido de 22 tablas, las extensiones y las transacciones abiertas quedaron
iguales antes y después. No se comparó el Vault: el modo de solo lectura no lo ve, y los 8 archivos no lo tocan.

## Fallos
1. **Corregido. La contraseña se podía cambiar sin escribir la actual.** En local se rechaza. Es un ajuste de Auth en la nube
   (*Require current password*), no del código. La prueba cambió la del barbero ficticio y la restauró.
   Tras activarlo: sin la actual y con una incorrecta se rechaza; con la correcta se acepta. Contraseña restaurada.
   Sí funcionan el mínimo de 10 caracteres y la exigencia de letras y números.
2. **Primer intento de pgTAP fallido** (0 pruebas ejecutadas): la herramienta usa un rol sin acceso a `extensions`.
   Se resolvió en copias temporales con `set local role postgres`. El repositorio no cambió.

## Inconcluso o no probado
- **Archivos 02, 04 y 05:** hacen `delete from vault.secrets` sobre el secreto real y luego lo deshacen. No se
  ejecutaron para no tocar datos preexistentes (decisión del dueño). Pasan en local y en la CI. Cubren disponibilidad, reservas, tickets y autorización de datos.
- **Reserva pública completa:** exige un ticket firmado con el secreto, que nadie ha leído. Queda para el 8.3.
- `notifications` y `customer_consents` no tenían filas en la barbería atacada: por la API no se probó ahí la
  escritura. Su aislamiento lo cubre el archivo 09 de pgTAP, que sí pasó.
- Tiempo real, correo de recuperación y captcha de Auth: no probados.
- El formato exacto del secreto no se leyó. La base lo acepta como configurado y rechaza tickets falsos.

## Datos que se conservan para el 8.3
2 barberías (`prueba-norte`, `prueba-sur`), 3 usuarios `@example.com`, 6 servicios, horarios, 5 clientes, 5 reservas,
1 bloqueo y 1 cierre. Las contraseñas están en el equipo del dueño, en `~/.config/barberturnos/pruebas.env` (solo
lectura para su usuario), fuera del repositorio.

## Variables de entorno del sitio de pruebas (8.3)

| Variable | De dónde sale | Secreta |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase, página principal del proyecto | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → API Keys, la *publishable* | No |
| `NEXT_PUBLIC_SITE_URL` | Dirección https del sitio de Netlify | No |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile | No |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile | **Sí** |
| `BOOKING_TICKET_SECRET` | Supabase → Vault, `booking_ticket_secret` | **Sí** |
| `APP_ENV` | `pruebas`, solo si se usan las claves de prueba de Turnstile | No |

Las secretas las copia el dueño de un panel a otro, nunca por el chat ni GitHub. Producción tendrá su propio
proyecto, secreto y claves. La `service_role` no se usa.

## Antes de crear producción
Cerrar el permiso de la herramienta en el PC (`npx supabase logout`): puede abarcar todos los proyectos de la cuenta.
