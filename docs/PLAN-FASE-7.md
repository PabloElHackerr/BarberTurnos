# Plan de la Fase 7: Pruebas

> **Estado: implementado el 2026-12-02; pendiente de la revisión del dueño.** La Fase 8 y el despliegue necesitan su aprobación expresa.

## Condiciones del dueño

- Corregir directamente solo errores pequeños, con prueba y sin alterar las reglas del negocio.
- Consultar antes cualquier cambio de arquitectura, seguridad, base de datos o reglas del negocio.
- Pruebas destructivas solo en local y con datos ficticios.
- Conservar las 329 pruebas de partida (74 unitarias, 154 de base, 48 de integración y 53 E2E).

## Tareas

| # | Tarea | Estado |
|---|---|---|
| 7.0 | Plan, cierre de la Fase 6 y matriz de requisitos | ✅ [MATRIZ-PRUEBAS.md](MATRIZ-PRUEBAS.md) |
| 7.1 | Sospechas iniciales (días especiales, bloqueos simultáneos, citas en el pasado) y datos de clientes | ✅ |
| 7.2 | Modificaciones: base, integración y pantalla | ✅ |
| 7.3 | Simultaneidad: reprogramar, cancelar, bloquear y cruces de duración | ✅ |
| 7.4 | Disponibilidad, horarios y duraciones con agendas generadas y repetibles | ✅ |
| 7.5 | Registro y cancelaciones: doble toque, respuesta perdida, carreras | ✅ |
| 7.6 | Permisos y aislamiento: matriz completa; falla si aparece una tabla o función sin clasificar | ✅ |
| 7.7 | E2E pendientes del panel: reprogramar, clientes, notas, servicios y configuración | ✅ |
| 7.8 | Pantallas de error con pruebas y acciones de GitHub sin el aviso de Node 20 | ✅ |
| 7.9 | Safari (WebKit) para el flujo público | ✅ 9/9 en CI (46949415977) |
| 7.10 | Repetición de todas las suites, informe y capturas | ✅ |

## Criterios de terminado

- Los 9 temas de la especificación tienen pruebas en la matriz.
- En las carreras: 0 citas cruzadas y 0 bloqueos mutuos, repetidas 20 veces en local.
- 0 accesos indebidos entre barberías o roles.
- E2E correctas en celular y escritorio 3 veces seguidas. CI en verde y por debajo de 15 minutos.

## Fallos encontrados y corregidos

| # | Fallo | Corrección | Pruebas |
|---|---|---|---|
| 1 | Una reserva pública podía mostrar el nombre de un cliente existente y cambiar su correo | Migración 011: nombre por cita; el público no modifica fichas | `07_booking_privacy`, E2E |
| 2 | Una cita se podía reprogramar hacia el pasado | Migración 012 y comprobación en el servidor. Crear citas manuales pasadas sigue permitido, ahora también en el formulario | `08_schedule_safety`, E2E |
| 3 | Un bloqueo simultáneo con una reserva no la contaba, y se podía confirmar una reserva dentro de un bloqueo que se guardaba | Migración 013: mismo candado que las reservas | `schedule-races` |
| 4 | Reemplazar un día especial se hacía en dos pasos; un fallo dejaba abierto un día cerrado | Migración 013: reemplazo atómico | `08_schedule_safety`, `schedule-races`, E2E |
| 5 | Si se perdía la respuesta después de guardar, el mensaje invitaba a reservar otra vez | Solo el texto del mensaje | E2E |

Las pruebas reprodujeron los fallos 1 a 4 antes de corregirlos; algunas de funciones nuevas fallaban al principio solo
porque la función no existía. Las de carreras se comprobaron además quitando el candado: fallan las 7.

## Resultados finales

| Suite | Antes | Ahora |
|---|---|---|
| Unitarias | 74 | 74 |
| Base de datos (pgTAP) | 154 | 234 |
| Integración | 48 | 68 |
| E2E celular y escritorio | 53 | 85 (3 vueltas seguidas en local, 85/85) |
| E2E Safari (WebKit, solo CI) | 0 | 9 |

La CI 47000008820 falló (93 de 94) por una prueba inestable que ya existía, "el barbero no ve ni abre las
secciones del dueño": no esperaba la redirección a `/admin`, que cancelaba la navegación siguiente
(reproducido 5 de 60 veces; nunca se mostró contenido del dueño). Ahora la espera y además revisa la
respuesta del servidor: 60 repeticiones correctas.

La CI 47002277109 (`6fdb350`) pasó dos veces seguidas: 94/94 E2E en ambas, unos 9 minutos la segunda.

## Observaciones sin cambiar

- Al reprogramar en pantallas estrechas, horas como "10:00 a. m." se parten en dos líneas.
- `global-error.tsx` usa la letra genérica del navegador: no carga las fuentes del layout raíz.
- Cambiar el horario **semanal** no usa el candado de las reservas: una reserva que se guarda en ese instante
  puede quedar con el horario anterior. Comprobado en local (2026-12-02) con una sonda temporal; corregirlo exige una
  migración: **pendiente de decisión del dueño**. Tampoco avisa de citas que quedan fuera.
- `npm ci` avisa de que ESLint 9 ya no tiene soporte. No afecta a la app.
