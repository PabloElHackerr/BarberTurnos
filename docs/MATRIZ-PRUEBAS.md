# Matriz de pruebas

Qué prueba respalda cada tema de la Fase 7. Archivos: `supabase/tests/` (base de datos, pgTAP),
`tests/integration/` (API real contra Supabase local) y `tests/e2e/` (navegador). Además hay 74 pruebas
unitarias junto al código (`src/**/*.test.ts`).

| Tema | Base de datos | Integración | Navegador |
|---|---|---|---|
| Registro de reservas | `02`, `04` ticket, `05` autorización, `07` datos del cliente | `booking-service`, `booking-ticket`, `limits`, `turnstile` | `reserva-publica`: flujo completo, captcha, límite, doble toque, respuesta perdida |
| Disponibilidad | `02`, `10` (60 agendas generadas) | `booking-service` | `reserva-publica`, `panel` |
| Reservas simultáneas | `02` (restricción anti-solape) | `concurrency`, `admin-panel`, `modifications` (carreras × 20), `schedule-races` | `reserva-publica`: otro gana el horario |
| Cancelaciones | `02` | `booking-service`, `modifications`: cliente y barbero a la vez, cancelación desactivada | `reserva-publica`, `panel` |
| Modificaciones | `08` | `modifications` | `panel-cambios`: reprogramar, hora tomada por otro, notas y ficha |
| Horarios laborales | `02`, `03`, `08` días especiales, `11` horario semanal | `schedule-races` | `panel`: bloqueo y festivo; `panel-cambios`: horario semanal y aviso de citas fuera |
| Duraciones de servicios | `02`, `10` (15 a 90 min) | `modifications`: 15 a 60 min cruzados; cambiar el servicio no altera citas | `panel-cambios`: crear y editar servicios |
| Permisos de usuarios | `01`, `03`, `09` (matriz completa) | `admin-panel` | `panel`: el barbero no abre secciones del dueño |
| Seguridad entre barberías | `01`, `03`, `04`, `05`, `06`, `08`, `09` | `admin-panel` | `panel-cambios`: identificadores ajenos y petición manipulada |
| Errores y sesión | | | `errores`, `sesion`, `cabeceras` (CSP y accesibilidad) |

Garantías que conviene conocer:

- **`09_permissions_matrix`** recorre el catálogo de Postgres. Si se añade una tabla, una columna editable o
  una función accesible sin clasificarla, falla hasta que alguien decida quién puede usarla.
- **`10_generated_agendas`** usa semilla fija: los mismos 60 casos siempre. Compara lo ofrecido con un cálculo
  independiente y con lo que de verdad se puede reservar, cada 5 minutos.
- **`schedule-races`** deja una transacción abierta a propósito, así la carrera ocurre siempre.
- Las pruebas de datos, carreras, permisos y agendas se validaron alterando la protección en local
  (candado, política abierta, tabla nueva, margen ignorado): fallaron como debían.

Safari (WebKit) ejecuta `reserva-publica` solo en CI. No sustituye una prueba en un iPhone real.
