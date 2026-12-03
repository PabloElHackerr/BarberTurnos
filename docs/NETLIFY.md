# Netlify Free + Supabase Free

Adaptación hecha en la rama `infra-netlify` (paso 8.1). **Nada está desplegado.** El paquete se compiló y se
ejecutó en local con la herramienta oficial (`netlify-cli` 27.22.0, `@netlify/plugin-nextjs` 5.16.10, Node 24).

## Qué cambió

| Cambio | Motivo |
|---|---|
| IP del visitante desde `Netlify.context.ip` | Sin esto, todos los clientes compartirían el límite de 10 reservas por hora |
| HSTS y HTTPS forzado según `NEXT_PUBLIC_SITE_URL`, ya no según Vercel | Vale para cualquier hosting. En Netlify y Vercel la compilación falla si no es `https://` |
| Claves de prueba del captcha rechazadas en sitios https, salvo `APP_ENV=pruebas` | Si se olvida configurar, se rechazan |
| `proxy.ts` reutiliza el nonce en su segunda ejecución | Netlify lo ejecuta en el edge y otra vez en la función. Sin esto la CSP bloqueaba todos los scripts |
| Next no comprime cuando compila Netlify | En local, el HTML llegaba marcado como gzip sin estarlo |
| `netlify/edge-functions/limite-peticiones.ts` | 300 peticiones por minuto e IP. Free permite 2 reglas. Tarda hasta 10 s en actuar |

No cambiaron la base de datos, las reservas ni las reglas del negocio.

## Límite de reservas por IP

El contador vive en Postgres, con candado, así que no depende de la memoria de ninguna instancia. Una prueba
lanza 4 procesos independientes a la vez con 16 reservas de la misma IP: entran exactamente 10.

En el emulador, una reserva con `x-forwarded-for`, `x-real-ip`, `client-ip`, `x-vercel-forwarded-for` o
`x-nf-client-connection-ip` falsas se guardó con la IP de la conexión. **Falta demostrarlo en un sitio
publicado (8.3):** `context.ip` sale por dentro de `x-nf-client-connection-ip`, y no se encontró documentación
oficial que diga que la red de Netlify la sobrescribe siempre.

## Variables

Se ponen en el panel de Netlify, nunca en `netlify.toml` ni en el chat: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`,
`TURNSTILE_SECRET_KEY` y `BOOKING_TICKET_SECRET`. `APP_ENV=pruebas` solo en el sitio de pruebas.
La app no usa `service_role`.

**Publicar solo desde GitHub, nunca con `netlify deploy` desde un PC:** el adaptador copia los `.env` de la
carpeta dentro de la función.

## Condiciones comerciales (consultadas el 2026-12-02)

- [FAQ oficial](https://www.netlify.com/solutions/web-applications/): "Netlify's Free plan has no restriction on
  commercial use, so you can launch a product and charge for it within the plan's credit limit."
- Contrato Self-Serve (4 de noviembre de 2026), 2.5: prohíbe revender Netlify como servicio independiente, "except
  that Customer may use the Services to build, deploy, and host sites and applications for third parties".
- 4.1: el plan gratuito no genera cobros; si se supera, Netlify puede pausar el servicio.
- **Riesgo, 5.1:** Netlify puede cambiar, suspender o retirar un sitio gratuito en cualquier momento, con o sin
  aviso, y no garantiza disponibilidad. 6.2: las copias de seguridad son responsabilidad del cliente.

## Créditos: 300 al mes

Medido en el emulador: media de 0,68 s por respuesta (1023 respuestas).

| Acción | Peticiones | Dinámicas |
|---|---|---|
| Reserva completa | 32 | 8 |
| Abrir `/admin` | 48 | 23 |
| Abrir `/admin/turnos` | 53 | 26 |
| Abrir `/admin/calendario` | 43 | 15 |

Uso supuesto: 170 reservas y otras tantas visitas al mes, 30 aperturas del panel al día y un monitor cada 5 minutos.

| Concepto | Créditos |
|---|---|
| Cómputo (unas 30.000 respuestas × 0,68 s × 1 GB) | 57 |
| Peticiones (unas 63.000; hasta el triple si el edge cuenta aparte) | 13 a 38 |
| Transferencia (unos 0,25 GB) | 5 |
| 4 publicaciones de producción | 60 |
| **Total** | **135 a 160** |

Los conteos son medidos y el uso es un supuesto. La duración real (arranque en frío, distancia a Supabase) solo
se puede medir publicado: es el paso 8.4. Al agotarse los 300 créditos **todos los sitios se pausan**. El plan
Free no permite recargas.

### Incidente del 2026-12-03: 15 créditos gastados

Al importar el repositorio, Netlify publicó `main` como producción en el acto: quedaron 285 de 300 créditos. No hubo
costo en dinero, el sitio responde 401 sin sesión y `main` no cambió. Las barreras de abajo están en la rama
`produccion` y en `infra-netlify`, no en `main`. **La próxima importación (8.7):** elegir la rama antes de confirmar o contar con ese gasto.
No usar el cuadro del agente de IA de Netlify: puede gastar créditos y cambiar código.

### Cómo se evitan las publicaciones de producción

Solo cuesta 15 créditos una publicación de producción **que termina bien**. Las de rama no cuestan créditos por
publicar, aunque sus visitas y cómputo sí consumen. Barreras, de fuera adentro:

1. En el panel, la rama de producción es `produccion`, donde no se sube nada. `main` no está conectada a ninguna publicación.
2. `ignore` en `netlify.toml` cancela cualquier compilación de producción. No frena los *build hooks*: no se crean.
3. Las variables se ponen solo en *Branch deploys*. Sin `NEXT_PUBLIC_SITE_URL` https, la compilación falla (0 créditos).
4. *Branch deploys* solo para `infra-netlify`. *Deploy Previews* desactivadas: el repositorio es público y un
   *fork* podría abrir una petición para intentar leer las variables.
5. *Auto recharge* está desactivada por defecto y el plan Free no la tiene. Para frenarlo todo: *Stopped builds*.

## Volver atrás

- **Código:** la etiqueta `estable-fase-7` (`6da0260`) es la versión anterior y `main` no se ha tocado.
  `git switch main` basta. Si la rama ya se hubiera fusionado: `git revert -m 1 <commit de fusión>`.
- **Base de datos:** nada que revertir; este paso no añade migraciones.
- **Sitio publicado (a partir de 8.3):** Netlify → Deploys → elegir el anterior → *Publish deploy*. No gasta créditos.
