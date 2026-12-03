# Plan de la Fase 6: integración, protección contra abusos y validación de punta a punta

> **Estado: implementado, probado por el dueño en su celular y cerrado formalmente el 2026-12-02. Los pendientes de la sección 7 siguen vigentes salvo los marcados.** Decisiones: ticket firmado (A), rechazar si Cloudflare falla, captcha en el login, CI y Habeas Data en esta fase.

## 1. Problemas encontrados en la revisión

1. **El plan de Turnstile de `SECURITY.md` es insuficiente:** `create_public_booking` se puede
   llamar directamente contra Supabase con la clave pública, saltándose Next.js y el captcha.
2. No hay límite de peticiones en las rutas públicas.
3. Faltan cabeceras Content-Security-Policy y HSTS.
4. Faltan `loading.tsx` en el panel, `global-error.tsx` y páginas 404 generales; el manejo de
   errores de red o sesión expirada no es uniforme.
5. Las citas pasadas quedan "Confirmadas" si el barbero no las cierra (indicadores en 0).
6. No hay recuperación ni cambio de contraseña; Supabase Auth acepta 6 caracteres sin requisitos.
7. El calendario no se actualiza en vivo con los días especiales ni sombrea los de horario especial.
8. Si un usuario pertenece a varias barberías, el panel toma la primera sin preguntar.
9. Las pruebas de navegador fueron manuales: no son repetibles y no hay CI.

## 2. Objetivo y alcance

Que todo funcione de forma integrada, resista abusos y falle bien, con pruebas automáticas que lo
demuestren, dejando el sistema listo para el despliegue de la Fase 8.

**No incluye:** WhatsApp, pagos, alta de barberías por cuenta propia, varios barberos en la
interfaz ni despliegue en la nube.

## 3. Tareas

| # | Tarea | Detalle | Tamaño |
|---|---|---|---|
| 6.1 | Ticket firmado para reservar | Migración: la reserva pública exige un ticket de un solo uso emitido por el servidor tras validar Turnstile, firmado con un secreto en Supabase Vault, válido 10 min y ligado a la barbería. Se retira a `anon` el permiso de reservar sin ticket. La lógica de disponibilidad y concurrencia no cambia | L |
| 6.2 | Turnstile en la reserva | Widget en "Tus datos", validación en el servidor y mensaje si falla. Claves de prueba oficiales en local | M |
| 6.3 | Límite por IP | Hash de IP con sal dentro del ticket; límite configurable de reservas por IP y hora en la base | M |
| 6.4 | Captcha en el login | Protección nativa de Supabase Auth con Turnstile; mensajes genéricos | S |
| 6.5 | Contraseñas | Cambio desde el panel, recuperación por correo (`/auth/confirm`, PKCE), mínimo 10 caracteres; probado con Mailpit | M |
| 6.6 | Errores y carga | `loading.tsx`, error global, 404 general y del panel; sesión expirada → login sin perder el contexto | M |
| 6.7 | Citas por cerrar | Bloque en Inicio con citas pasadas confirmadas y botones "Atendida"/"No asistió"; filtro en Turnos | S |
| 6.8 | Calendario | Días especiales en vivo y sombreado de horarios especiales | S |
| 6.9 | Varias barberías | Selector con cookie firmada; pertenencia verificada en cada petición | S |
| 6.10 | Cabeceras | CSP con nonce (Supabase, realtime, Cloudflare), primero en modo solo informar; HSTS en producción | M |
| 6.11 | Validaciones alineadas | Tabla única de límites igual a las restricciones SQL, con pruebas de casos límite | S |
| 6.12 | Pruebas de punta a punta | `@playwright/test` en celular y escritorio, base limpia, revisión de accesibilidad | L |
| 6.13 | CI | GitHub Actions: lint, tipos, unitarias, pgTAP, integración, build y E2E con Supabase local | M |
| 6.14 | Documentación | Corregir `SECURITY.md`, README y capturas | S |

Orden: `6.1 → 6.2 → 6.3`; `6.4` y `6.5` independientes; `6.6 → 6.7 → 6.8 → 6.9`; `6.10` después
de 6.2; `6.11`; al final `6.12 → 6.13 → 6.14`.

## 4. Dependencias, riesgos y seguridad

- Sin servicios de pago. Claves reales de Turnstile solo en la Fase 8, puestas por el dueño en
  Vercel, nunca en el chat.
- **Decisión 6.1:**
  - **A. Ticket firmado (recomendada):** si el secreto se filtra, solo permite saltarse el captcha.
  - B. `service_role` en el servidor: una filtración da acceso total a todas las barberías.

| Riesgo | Mitigación |
|---|---|
| CSP rompe Next, Turnstile o realtime | Modo solo informar primero y E2E que lo verifican |
| Cloudflare caído | Rechazar con mensaje claro; el barbero sigue creando reservas manuales |
| Varias personas en la misma IP | Límite generoso y configurable; solo cuenta reservas |
| IP falsificada | Solo se confía en la IP de la plataforma; se guarda su hash |
| Ticket reutilizado | Registro de tickets usados con caducidad y limpieza |
| Reloj desfasado | Caducidad calculada con la hora de la base |
| Enlace de recuperación manipulado | PKCE con `verifyOtp` y solo redirecciones internas |
| E2E inestables por fechas | Base limpia y fechas relativas futuras |
| Romper la Fase 4 | Las pruebas existentes siguen pasando sin cambiar lo que comprueban |

## 5. Criterios de terminado

- **pgTAP:** las 104 actuales más rechazos sin ticket, con ticket caducado, alterado, reutilizado o
  de otra barbería, llamada directa a la función antigua y exceso por IP.
- **Integración:** ataque directo a la API rechazado; Turnstile de prueba que aprueba → reserva,
  que falla → nada guardado; concurrencia con tickets → 1 ganadora; login con captcha;
  recuperación de contraseña con Mailpit.
- **E2E (celular y escritorio):** reservar → Mi cita → cancelar; horario ganado por otro; reserva
  manual → calendario → cancelar libera la hora pública; bloqueo/festivo ocultan horas; servicio
  desactivado oculto; sesión expirada; citas por cerrar actualizan ingresos; 404 y errores.
- **Seguridad:** CSP y HSTS presentes; ningún token en URLs ni registros; ninguna clave secreta en
  `.next/static`; `npm audit` sin vulnerabilidades altas.
- **Accesibilidad:** 0 problemas graves o críticos.
- **Calidad:** lint, tipos, build y CI en verde en GitHub.

## 6. Pendiente para producción y comercialización

**Piloto (Fase 8):** Supabase Pro, Vercel y dominio, SMTP propio, claves reales de Turnstile y
firewall, alta segura del dueño, monitoreo (Sentry), copias de seguridad, y requisitos de la Ley
1581 de 2012 (política de privacidad, autorización de datos con registro, eliminar o anonimizar
clientes), validados con un asesor.

**Comercialización:** alta por cuenta propia; varios barberos; recordatorios por WhatsApp o correo
(iniciar pronto el trámite con Meta); suscripciones (Wompi o Mercado Pago), límites por plan y
facturación DIAN; consola de plataforma; marca por barbería; reprogramar desde el enlace, .ics y
anticipos; reportes y CSV; página comercial y PWA; pruebas de carga, retención de datos y soporte.

## 7. Pendientes tras la revisión del dueño (2026-12-02)

Aceptación provisional sobre el commit `b551cca` (CI 46923001241). El dueño confirmó después la prueba en su celular y cerró la fase.

| # | Pendiente | Estado |
|---|---|---|
| 1 | Prueba física en el celular del dueño, sobre todo el botón "Revisar reserva". En la emulación se perdió a veces un toque justo al habilitarse; la causa exacta no está determinada. | ✅ Correcto en el celular del dueño |
| 2 | Límite de 10 reservas por hora y conexiones compartidas: comportamiento descrito en [SECURITY.md](SECURITY.md#límite-por-conexión-y-conexiones-compartidas). | ✅ Documentado |
| 3 | Autorización de datos en **reservas manuales**: hoy no se registra. Lo define el asesor legal (pregunta 4 de [legal/autorizacion-datos.md](legal/autorizacion-datos.md)); no se implementa nada antes. | ⏳ Asesor legal |
| 4 | Actualizar las acciones de GitHub que avisan por Node.js 20. El aviso nombra `actions/checkout@v4` y `actions/setup-node@v4`; revisar también `actions/upload-artifact@v4`, que solo se ejecuta si algo falla. | ✅ Hecho en la Fase 7 (7.8) |
| 5 | `src/app/error.tsx`, `src/app/admin/error.tsx` y `src/app/global-error.tsx` no tenían pruebas automáticas (ahora: `tests/e2e/errores.spec.ts`). Las páginas 404 y el aviso "sin conexión" sí. | ✅ Hecho en la Fase 7 (7.8) |

## Decisiones del dueño (resueltas el 2026-12-02)

1. Turnstile: opción A (recomendada) u opción B.
2. Si Cloudflare no responde: rechazar (recomendado) o dejar pasar sin captcha.
3. Captcha en el login: sí (recomendado).
4. CI en GitHub Actions en esta fase: sí (recomendado).
5. ¿Adelantar la casilla de Habeas Data a esta fase?
