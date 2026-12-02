# Autorización de tratamiento de datos personales

> ⚠️ **BORRADOR. Un abogado debe revisarlo antes de producción.** Lo redactó un asistente de
> programación: no es asesoría legal.

- **Versión vigente:** `2026-12-02`
- **Dónde vive:** tabla `privacy_notices` (migración `20261204000008_data_consent.sql`). Una prueba
  de integración comprueba que coincide con este documento.
- **Dónde se ve:** casilla del paso "Tus datos" y página `/reservar/<barbería>/privacidad`.
- `{{barberia}}`, `{{direccion}}` y `{{contacto}}` se completan con los datos de cada barbería.

## Cómo se registra

- La casilla empieza siempre desmarcada. Sin ella no se puede continuar, y la base de datos rechaza
  la reserva si no llega la versión vigente.
- `customer_consents` guarda barbería, cliente, reserva, versión aceptada y fecha y hora (reloj de
  la base), en la misma transacción que la reserva. No se puede editar.
- El panel muestra la última autorización en la ficha del cliente.

## Cómo cambiar el texto

Nunca se edita una versión publicada. Se crea una migración que inserta otra fila con una versión
nueva, y se actualizan este documento y `CONSENT_VERSION` en `tests/integration/helpers.ts`.

## Preguntas para el abogado

1. ¿Basta con el nombre comercial, la dirección y el teléfono del responsable, o hace falta razón
   social, NIT y correo? Hoy la app no guarda razón social ni NIT.
2. ¿Qué contrato de transmisión de datos necesitan la barbería (responsable) y BarberTurnos
   (encargado)? ¿Y los proveedores en el exterior (Supabase, Vercel, Cloudflare)?
3. ¿Qué plazo concreto de conservación se debe fijar?
4. ¿Cómo debe quedar constancia de la autorización en las **reservas manuales** (teléfono o local)?
   Hoy no se registra.
5. ¿Es suficiente el texto sobre menores de edad?
6. ¿Aplica el Registro Nacional de Bases de Datos (RNBD) a las barberías o a la plataforma?
7. Las notas del panel son texto libre. Se quitó la sugerencia de anotar alergias, porque los datos
   de salud son sensibles. ¿Hace falta una advertencia adicional?
8. Falta el procedimiento para eliminar o anonimizar a un cliente que lo pida (previsto antes del piloto).

## Texto de la casilla

Autorizo a {{barberia}} a tratar mis datos personales para gestionar mi cita, según la política de tratamiento de datos.

## Texto completo

## Responsable del tratamiento
{{barberia}}, {{direccion}}. Contacto: {{contacto}}.

## Qué datos recogemos
Tu nombre y tu número de celular. Tu correo electrónico, solo si decides darlo. También guardamos los datos de tus citas: servicio, fecha, hora y estado. Para prevenir abusos conservamos durante poco tiempo un identificador cifrado de tu conexión, que no permite conocer tu dirección IP sin una clave secreta.

## Para qué los usamos
- Registrar, confirmar, reprogramar y cancelar tus citas.
- Contactarte sobre esas citas.
- Llevar el historial de atención de la barbería.
- Prevenir reservas falsas y abusos.

No usamos tus datos para publicidad ni los vendemos.

## Quién más los trata
La barbería usa la plataforma BarberTurnos y proveedores de alojamiento, base de datos y seguridad que tratan los datos por encargo suyo. Algunos pueden tener servidores fuera de Colombia.

## Tus derechos
Como titular puedes, de forma gratuita:
- Conocer, actualizar y rectificar tus datos.
- Solicitar prueba de esta autorización.
- Saber qué uso se les ha dado.
- Revocar la autorización o pedir que se eliminen, cuando no exista un deber legal o contractual de conservarlos.
- Presentar quejas ante la Superintendencia de Industria y Comercio.

Para ejercerlos, escribe o llama a la barbería: {{contacto}}. Las consultas se responden en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles.

## Cuánto tiempo los conservamos
Mientras exista la relación con la barbería y durante el tiempo que exijan las normas aplicables.

## Menores de edad
Las reservas para menores de edad las debe hacer su padre, madre o representante legal.

## Normas aplicables
Ley 1581 de 2012 y Decreto 1074 de 2015.
