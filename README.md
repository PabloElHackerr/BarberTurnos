# Turnos · Reservas para barberías

Sistema de reservas y gestión de turnos para barberías. Usa Next.js 16, Supabase, Tailwind CSS 4 y shadcn/ui.

## Requisitos

- Node.js 24 o superior
- Docker Desktop con la integración WSL activada (para Supabase local)

## Puesta en marcha (desarrollo local)

```bash
npm install
cp .env.example .env.local     # luego completa los valores (ver abajo)
npm run db:start               # levanta Supabase local en Docker (la primera vez tarda)
npm run dev                    # http://localhost:3000
```

`npm run db:start` imprime las credenciales locales. Copia en `.env.local`:

- `API URL` → `NEXT_PUBLIC_SUPABASE_URL`
- `Publishable key` (o `anon key`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Supabase Studio local: http://127.0.0.1:54323

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compilación de producción |
| `npm run lint` / `npm run typecheck` | ESLint y TypeScript |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run db:start` / `db:stop` | Inicia o detiene Supabase local |
| `npm run db:reset` | Recrea la base local aplicando migraciones y seed |
| `npm run db:test` | Pruebas de base de datos (pgTAP) |
| `npm run db:types` | Regenera `src/types/database.ts` desde el esquema |

## Estructura

```
supabase/            Migraciones SQL, seed y pruebas pgTAP
src/app/             Rutas (páginas y layouts)
src/features/        Lógica por módulo (booking, availability, appointments…)
src/components/ui/   Componentes shadcn/ui
src/lib/             Infraestructura (supabase, env, formatos, teléfonos)
src/config/          Configuración global
src/types/           Tipos (database.ts se genera automáticamente)
src/proxy.ts         Refresco de sesión y protección optimista de /admin
```

## Seguridad

- En el navegador solo se usa la clave **pública**. Los datos se protegen con Row Level Security.
- La clave secreta (`service_role`) no se usa en esta versión y nunca debe llevar el prefijo `NEXT_PUBLIC_`.
- Los archivos `.env*` están en `.gitignore`, excepto `.env.example`.
