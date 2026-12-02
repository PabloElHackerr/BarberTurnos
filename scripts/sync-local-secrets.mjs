/**
 * SOLO Supabase LOCAL. Genera (si falta) BOOKING_TICKET_SECRET en .env.local y lo
 * guarda en el Vault de la base local. Nunca imprime el secreto ni lo pasa como
 * argumento de un proceso. También añade las claves de PRUEBA públicas de Turnstile si faltan.
 * Se ejecuta solo después de `npm run db:reset`.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";

const ENV_FILE = ".env.local";
const CONTAINER = "supabase_db_barber";

const env = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
let secret = env.match(/^BOOKING_TICKET_SECRET=([0-9a-f]{64})\s*$/m)?.[1];

if (!secret) {
  if (/^BOOKING_TICKET_SECRET=./m.test(env)) {
    console.error(`BOOKING_TICKET_SECRET en ${ENV_FILE} debe tener 64 caracteres hexadecimales.`);
    process.exit(1);
  }
  secret = randomBytes(32).toString("hex");
  appendFileSync(
    ENV_FILE,
    `${env && !env.endsWith("\n") ? "\n" : ""}\n# Firma de tickets de reserva (solo servidor; generado por scripts/sync-local-secrets.mjs)\nBOOKING_TICKET_SECRET=${secret}\n`,
    { mode: 0o600 },
  );
  console.log(`BOOKING_TICKET_SECRET generado en ${ENV_FILE}.`);
}

const testKeys = {
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
  TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
};
for (const [name, value] of Object.entries(testKeys)) {
  if (!new RegExp(`^${name}=.`, "m").test(readFileSync(ENV_FILE, "utf8"))) {
    appendFileSync(ENV_FILE, `${name}=${value}\n`);
  }
}

// `secret` es hexadecimal (validado arriba): es seguro dentro del SQL.
// SELECT y no DO: pg_stat_statements guardaría el texto completo de un bloque DO.
const sql = `
select vault.update_secret(id, '${secret}') from vault.secrets where name = 'booking_ticket_secret';
select vault.create_secret('${secret}', 'booking_ticket_secret', 'Firma de tickets de reserva pública')
where not exists (select 1 from vault.secrets where name = 'booking_ticket_secret');`;

try {
  execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-q", "-v", "ON_ERROR_STOP=1"], {
    input: sql,
    stdio: ["pipe", "ignore", "ignore"],
  });
} catch {
  // Sin el mensaje original: podría contener el SQL con el secreto.
  console.error(`No se pudo guardar el secreto en Vault. ¿Está en marcha Supabase local (${CONTAINER})?`);
  process.exit(1);
}
console.log("Secreto de tickets sincronizado con el Vault local.");
