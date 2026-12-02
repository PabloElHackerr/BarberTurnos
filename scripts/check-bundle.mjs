/** Falla si algún secreto del servidor llegó a los archivos que descarga el navegador. Nunca imprime los valores. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = ".next/static";
if (!existsSync(DIR)) {
  console.error("Compila primero: npm run build");
  process.exit(1);
}

const env = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const needles = new Map([
  ["nombre de la variable SUPABASE_SECRET_KEY", "SUPABASE_SECRET_KEY"],
]);
for (const [, name, value] of env.matchAll(/^(\w+)=(.+)$/gm)) {
  if (!name.startsWith("NEXT_PUBLIC_") && value.trim().length >= 8) needles.set(name, value.trim());
}
if (!needles.has("BOOKING_TICKET_SECRET")) {
  console.error("Falta BOOKING_TICKET_SECRET en .env.local: no habría nada real que buscar.");
  process.exit(1);
}

const files = readdirSync(DIR, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
const leaks = [];
for (const file of files) {
  const path = join(file.parentPath, file.name);
  const text = readFileSync(path, "latin1");
  for (const [label, needle] of needles) if (text.includes(needle)) leaks.push(`${path}: ${label}`);
  // Clave completa: supabase-js incluye el prefijo suelto para reconocerla.
  if (/sb_secret_[\w-]{8,}/.test(text)) leaks.push(`${path}: clave secreta de Supabase`);
  // JWT con rol service_role (formato antiguo de las claves).
  for (const [, payload] of text.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)) {
    if (Buffer.from(payload, "base64url").toString().includes("service_role")) leaks.push(`${path}: JWT service_role`);
  }
}

if (leaks.length) {
  console.error(`Secretos en el navegador:\n${leaks.join("\n")}`);
  process.exit(1);
}
console.log(`${files.length} archivos revisados, ${needles.size} patrones: sin secretos.`);
