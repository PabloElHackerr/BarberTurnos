# Capturas

Organizadas por fase y separadas por dispositivo:

```
docs/capturas/
├── fase-4-reservas/      Página pública de reservas
│   ├── movil/            375–390 px de ancho
│   └── escritorio/       1366 px de ancho
├── fase-5-panel/         Panel del barbero
│   ├── movil/            390 × 844
│   └── escritorio/       1440 × 900
├── fase-6-seguridad/     Seguridad, errores y mejoras del panel
│   ├── movil/            390 × 844
│   └── escritorio/       1440 × 900
└── fase-7-pruebas/       Correcciones de la fase de pruebas y pantallas de error
    ├── movil/            390 × 844
    └── escritorio/       1440 × 900
```

Se tomaron con datos reales de Supabase local: las reservas se crearon por la API pública (como
clientes) y desde el propio panel. Las excepciones de la Fase 6 se indican en su sección.

## Fase 7 · Pruebas

Datos ficticios en la base local. Los errores se provocaron a propósito (permiso retirado o fallo forzado).

| # | Pantalla | Celular | Escritorio |
|---|---|---|---|
| 01 | Revisar antes de confirmar | [ver](fase-7-pruebas/movil/01-revisar-reserva.png) | [ver](fase-7-pruebas/escritorio/01-revisar-reserva.png) |
| 02 | "Mi cita" muestra el nombre escrito al reservar, aunque la ficha de ese celular tenga otro | [ver](fase-7-pruebas/movil/02-mi-cita-nombre-de-la-reserva.png) | [ver](fase-7-pruebas/escritorio/02-mi-cita-nombre-de-la-reserva.png) |
| 03 | Se perdió la respuesta: avisa de que la reserva ya quedó guardada | [ver](fase-7-pruebas/movil/03-reserva-ya-guardada.png) | [ver](fase-7-pruebas/escritorio/03-reserva-ya-guardada.png) |
| 04 | Error de la página pública | [ver](fase-7-pruebas/movil/04-error-pagina-publica.png) | [ver](fase-7-pruebas/escritorio/04-error-pagina-publica.png) |
| 05 | Error global | [ver](fase-7-pruebas/movil/05-error-global.png) | [ver](fase-7-pruebas/escritorio/05-error-global.png) |
| 06 | Panel: nombre de la cita y de la ficha | [ver](fase-7-pruebas/movil/06-cita-y-ficha-del-cliente.png) | [ver](fase-7-pruebas/escritorio/06-cita-y-ficha-del-cliente.png) |
| 07 | Reprogramar | [ver](fase-7-pruebas/movil/07-reprogramar.png) | [ver](fase-7-pruebas/escritorio/07-reprogramar.png) |
| 08 | Reprogramar al pasado: rechazado | [ver](fase-7-pruebas/movil/08-reprogramar-al-pasado-rechazado.png) | [ver](fase-7-pruebas/escritorio/08-reprogramar-al-pasado-rechazado.png) |
| 09 | Cita manual en una fecha pasada | [ver](fase-7-pruebas/movil/09-cita-manual-pasada.png) | [ver](fase-7-pruebas/escritorio/09-cita-manual-pasada.png) |
| 10 | Bloqueo que avisa de una cita existente | [ver](fase-7-pruebas/movil/10-bloqueo-avisa-citas.png) | [ver](fase-7-pruebas/escritorio/10-bloqueo-avisa-citas.png) |
| 11 | Error de una sección del panel | [ver](fase-7-pruebas/movil/11-error-en-el-panel.png) | [ver](fase-7-pruebas/escritorio/11-error-en-el-panel.png) |

## Fase 6 · Seguridad, errores y pruebas

El captcha muestra un aviso rosa porque usa las claves de prueba de Cloudflare. El límite por conexión
aparece en 1000 porque las pruebas lo suben; el valor normal es 10. Las citas pasadas se insertaron
directamente en la base: la app no permite reservar en el pasado.

| # | Pantalla | Celular | Escritorio |
|---|---|---|---|
| 01 | Datos del cliente: captcha y autorización de datos | [ver](fase-6-seguridad/movil/01-datos-captcha-autorizacion.png) | [ver](fase-6-seguridad/escritorio/01-datos-captcha-autorizacion.png) |
| 02 | Reserva confirmada | [ver](fase-6-seguridad/movil/02-reserva-confirmada.png) | [ver](fase-6-seguridad/escritorio/02-reserva-confirmada.png) |
| 03 | Política de tratamiento de datos | [ver](fase-6-seguridad/movil/03-tratamiento-de-datos.png) | [ver](fase-6-seguridad/escritorio/03-tratamiento-de-datos.png) |
| 04 | Cloudflare no responde: no se puede reservar y se explica | [ver](fase-6-seguridad/movil/04-captcha-no-disponible.png) | [ver](fase-6-seguridad/escritorio/04-captcha-no-disponible.png) |
| 05 | Inicio de sesión con captcha | [ver](fase-6-seguridad/movil/05-login-captcha.png) | [ver](fase-6-seguridad/escritorio/05-login-captcha.png) |
| 06 | Recuperar contraseña | [ver](fase-6-seguridad/movil/06-recuperar-contrasena.png) | [ver](fase-6-seguridad/escritorio/06-recuperar-contrasena.png) |
| 07 | Página inexistente | [ver](fase-6-seguridad/movil/07-pagina-404.png) | [ver](fase-6-seguridad/escritorio/07-pagina-404.png) |
| 08 | Inicio: citas por cerrar | [ver](fase-6-seguridad/movil/08-citas-por-cerrar.png) | [ver](fase-6-seguridad/escritorio/08-citas-por-cerrar.png) |
| 09 | Turnos: filtro por cerrar | [ver](fase-6-seguridad/movil/09-filtro-por-cerrar.png) | [ver](fase-6-seguridad/escritorio/09-filtro-por-cerrar.png) |
| 10 | Calendario: bloqueo | [ver](fase-6-seguridad/movil/10-calendario-bloqueo.png) | [ver](fase-6-seguridad/escritorio/10-calendario-bloqueo.png) |
| 11 | Calendario: día con horario especial | [ver](fase-6-seguridad/movil/11-calendario-horario-especial.png) | [ver](fase-6-seguridad/escritorio/11-calendario-horario-especial.png) |
| 12 | Cambiar contraseña | [ver](fase-6-seguridad/movil/12-cambiar-contrasena.png) | [ver](fase-6-seguridad/escritorio/12-cambiar-contrasena.png) |
| 13 | Configuración: reglas y límite por conexión | [ver](fase-6-seguridad/movil/13-limite-por-conexion.png) | [ver](fase-6-seguridad/escritorio/13-limite-por-conexion.png) |
| 14 | Sección inexistente del panel | [ver](fase-6-seguridad/movil/14-panel-404.png) | [ver](fase-6-seguridad/escritorio/14-panel-404.png) |
| 15 | Selector de barbería | [ver](fase-6-seguridad/movil/15-selector-de-barberia.png) | [ver](fase-6-seguridad/escritorio/15-selector-de-barberia.png) |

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
