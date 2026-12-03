# Turnos · Reservas para barberías

Sistema de reservas y gestión de turnos para barberías. Usa Next.js 16, Supabase, Tailwind CSS 4 y shadcn/ui.

- **Página pública de reservas**: `/reservar/<slug>`. El cliente reserva sin crear cuenta y recibe un enlace privado para ver o cancelar su cita.
- **Panel del barbero**: `/admin` (inicio, turnos, calendario, clientes, horarios, servicios y configuración).

[![CI](https://github.com/PabloElHackerr/BarberTurnos/actions/workflows/ci.yml/badge.svg)](https://github.com/PabloElHackerr/BarberTurnos/actions/workflows/ci.yml)

> ⚠️ **Antes de producción** faltan las claves reales, el secreto de tickets en la nube y la revisión legal.
> Ver [docs/SECURITY.md](docs/SECURITY.md#pendientes-obligatorios-antes-de-producción).

## Requisitos

- Node.js 24 o superior
- Docker Desktop con la integración WSL activada (para Supabase local)

## Puesta en marcha (desarrollo local)

```bash
npm install
cp .env.example .env.local     # luego completa los valores (ver abajo)
npm run db:start               # levanta Supabase local en Docker (la primera vez tarda)
npm run db:secrets             # genera el secreto de tickets en .env.local y lo guarda en el Vault local
npm run dev                    # http://localhost:3000
```

`npm run db:start` imprime las credenciales locales. Copia en `.env.local`:

- `API URL` → `NEXT_PUBLIC_SUPABASE_URL`
- `Publishable key` (o `anon key`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

`BOOKING_TICKET_SECRET` se deja vacío: lo completa `npm run db:secrets`. Las claves de Turnstile de
`.env.example` son las de prueba de Cloudflare. Los correos locales (recuperar contraseña) llegan a
Mailpit: http://127.0.0.1:54324

Supabase Studio local: http://127.0.0.1:54323

Panel local: http://localhost:3000/admin con `admin@barberia.local` / `barberia-local-123`
(usuario creado por `supabase/seed.sql`, **solo** para desarrollo local).

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compilación de producción |
| `npm run lint` / `npm run typecheck` | ESLint y TypeScript |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run test:integration` | Pruebas contra Supabase local: concurrencia, API pública y panel con sesión |
| `npm run test:e2e` | Reinicia la base local y prueba la compilación de producción en celular y escritorio (Playwright, incluye accesibilidad). La primera vez: `npx playwright install chromium`. Safari (WebKit) se prueba solo en CI |
| `npm run check:bundle` | Busca secretos en los archivos que descarga el navegador (después de `build`) |
| `npm run db:secrets` | Sincroniza el secreto de tickets local (incluido en `db:reset`) |
| `npm run db:start` / `db:stop` | Inicia o detiene Supabase local |
| `npm run db:reset` | Recrea la base local aplicando migraciones y seed |
| `npm run db:test` | Pruebas de base de datos (pgTAP) |
| `npm run db:types` | Regenera `src/types/database.ts` desde el esquema |

## Estructura

```
supabase/            Migraciones SQL, seed y pruebas pgTAP
src/app/             Rutas (páginas y layouts)
src/features/        Lógica por módulo: booking (público), auth, admin, dashboard,
                     appointments, calendar, customers, schedule, services, settings,
                     notifications
src/components/ui/   Componentes shadcn/ui
src/lib/             Infraestructura (supabase, env, formatos, teléfonos)
src/config/          Configuración global
src/types/           Tipos (database.ts se genera automáticamente)
src/proxy.ts         Refresco de sesión y protección optimista de /admin
tests/integration/   Pruebas contra Supabase local
tests/e2e/           Pruebas en navegador (Playwright)
.github/workflows/   CI: todas las suites en cada push
docs/                Base de datos, seguridad, matriz de pruebas y capturas
```

## Panel del barbero

| Sección | Qué permite |
|---|---|
| Inicio | Citas por cerrar, turnos de hoy, próximas reservas, clientes, completadas/canceladas del mes, ingresos y gráfico de los próximos 14 días |
| Turnos | Buscar por nombre o celular, filtrar por estado y fechas, crear reservas manuales, confirmar, completar, marcar inasistencia, cancelar, reprogramar, notas internas y nuevo enlace privado |
| Calendario | Día, semana, mes y lista; colores por estado; tocar un hueco para reservar; se actualiza en tiempo real, también con bloqueos y horarios especiales |
| Clientes | Lista con visitas, última visita y próxima cita; historial y notas por cliente |
| Horarios | Horario semanal con descansos, bloqueos (p. ej. cita médica) y festivos o días con horario especial |
| Servicios | Crear, editar, activar/desactivar y eliminar (archivar sin perder el historial) |
| Configuración | Enlace público y código QR, reglas de reserva, política de cancelación y datos de la barbería |

Las reservas nuevas y las cancelaciones de los clientes llegan como notificación en tiempo real.

## Documentación

- [Base de datos](docs/DATABASE.md): migraciones, modelo, disponibilidad y errores.
- [Seguridad](docs/SECURITY.md): enlaces privados, datos personales, roles y pendientes de producción.
- [Capturas](docs/capturas/README.md): por fase, separadas en celular y escritorio.

## Seguridad

- En el navegador solo se usa la clave **pública**. Los datos se protegen con Row Level Security.
- La clave secreta (`service_role`) no se usa en esta versión y nunca debe llevar el prefijo `NEXT_PUBLIC_`.
- Los archivos `.env*` están en `.gitignore`, excepto `.env.example`.
- Detalles y pendientes obligatorios: [docs/SECURITY.md](docs/SECURITY.md).
