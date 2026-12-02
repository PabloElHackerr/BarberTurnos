# Capturas

Organizadas por fase y separadas por dispositivo:

```
docs/capturas/
├── fase-4-reservas/      Página pública de reservas
│   ├── movil/            375–390 px de ancho
│   └── escritorio/       1366 px de ancho
└── fase-5-panel/         Panel del barbero
    ├── movil/            390 × 844
    └── escritorio/       1440 × 900
```

Se tomaron con datos reales de Supabase local: las reservas se crearon por la API pública (como
clientes) y desde el propio panel. Nada es simulado.

## Fase 5 · Panel del barbero

### Celular

| # | Pantalla |
|---|---|
| 01 | [Inicio de sesión](fase-5-panel/movil/01-login.png) |
| 02 | [Inicio: indicadores y próximas citas](fase-5-panel/movil/02-inicio.png) |
| 03 | [Menú lateral](fase-5-panel/movil/03-menu.png) |
| 04 | [Turnos con filtros](fase-5-panel/movil/04-turnos.png) |
| 05 | [Ficha de la reserva: contacto, acciones y enlace privado](fase-5-panel/movil/05-detalle-reserva.png) |
| 06 | [Calendario, vista día](fase-5-panel/movil/06-calendario-dia.png) |
| 07 | [Horario semanal con descanso](fase-5-panel/movil/07-horarios.png) |
| 08 | [Bloqueo de horario (cita médica)](fase-5-panel/movil/08-bloqueos.png) |
| 09 | [Clientes](fase-5-panel/movil/09-clientes.png) |
| 10 | [Configuración: enlace y código QR](fase-5-panel/movil/10-configuracion-qr.png) |
| 11 | [Cliente: "Mi cita" con el nuevo enlace privado (token en `#`)](fase-5-panel/movil/11-mi-cita-enlace-privado.png) |
| 12 | [Cliente: cita cancelada desde su enlace](fase-5-panel/movil/12-mi-cita-cancelada.png) |

### Escritorio

| # | Pantalla |
|---|---|
| 01 | [Inicio de sesión](fase-5-panel/escritorio/01-login.png) |
| 02 | [Inicio: indicadores, próximas citas y gráfico de 14 días](fase-5-panel/escritorio/02-inicio.png) |
| 03 | [Turnos activos](fase-5-panel/escritorio/03-turnos.png) |
| 04 | [Ficha de la reserva](fase-5-panel/escritorio/04-detalle-reserva.png) |
| 05 | [Reserva manual creada: enlace para enviar al cliente](fase-5-panel/escritorio/05-reserva-manual-enlace.png) |
| 06 | [Calendario semanal con festivo cerrado](fase-5-panel/escritorio/06-calendario-semana.png) |
| 07 | [Calendario: bloqueo por cita médica y descanso del mediodía](fase-5-panel/escritorio/07-calendario-bloqueo.png) |
| 08 | [Clientes](fase-5-panel/escritorio/08-clientes.png) |
| 09 | [Historial y notas de un cliente](fase-5-panel/escritorio/09-cliente-historial.png) |
| 10 | [Horario semanal](fase-5-panel/escritorio/10-horario-semanal.png) |
| 11 | [Bloqueos](fase-5-panel/escritorio/11-bloqueos.png) |
| 12 | [Festivos y días especiales](fase-5-panel/escritorio/12-festivos.png) |
| 13 | [Servicios](fase-5-panel/escritorio/13-servicios.png) |
| 14 | [Configuración: QR, reglas de reserva y cancelación](fase-5-panel/escritorio/14-configuracion-qr.png) |
| 15 | [Notificaciones en tiempo real](fase-5-panel/escritorio/15-notificaciones.png) |

## Fase 4 · Página pública de reservas

> Estas capturas muestran el enlace "Mi cita" con el formato anterior (`/cita/<token>`). Desde la
> Fase 5 el token va en el fragmento (`/cita#<token>`); ver [SECURITY.md](../SECURITY.md).

### Celular

| # | Pantalla |
|---|---|
| 01 | [Elegir servicio](fase-4-reservas/movil/01-servicios.png) |
| 02 | [Elegir fecha y hora](fase-4-reservas/movil/02-fecha-hora.png) |
| 03 | [Datos del cliente](fase-4-reservas/movil/03-datos.png) |
| 04 | [Resumen antes de confirmar](fase-4-reservas/movil/04-resumen.png) |
| 05 | [Confirmación con enlace privado](fase-4-reservas/movil/05-confirmacion.png) |
| 06 | [Aviso: el horario se ocupó mientras reservaba](fase-4-reservas/movil/06-horario-ocupado.png) |
| 07 | [Confirmar cancelación](fase-4-reservas/movil/07-cancelar.png) |
| 08 | [Cita cancelada](fase-4-reservas/movil/08-cancelada.png) |

### Escritorio

| # | Pantalla |
|---|---|
| 01 | [Elegir servicio](fase-4-reservas/escritorio/01-servicios.png) |
| 02 | [Elegir fecha y hora](fase-4-reservas/escritorio/02-fecha-hora.png) |
| 03 | ["Mi cita" cancelada](fase-4-reservas/escritorio/03-mi-cita-cancelada.png) |
