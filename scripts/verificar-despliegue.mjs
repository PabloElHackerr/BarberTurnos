/**
 * Comprueba desde fuera un sitio publicado: cabeceras, nonce, secretos en el navegador y, con
 * --limite, el límite de peticiones. No necesita credenciales ni crea datos.
 * Uso: node scripts/verificar-despliegue.mjs https://sitio [slug] [--limite]
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const [site, slug = "prueba-norte"] = args;
if (!site) throw new Error("Falta la dirección del sitio");
const base = site.replace(/\/$/, "");
let failed = 0;
const check = (name, ok, info = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "OK   " : "FALLO"} ${name}${info ? ` (${info})` : ""}`);
};

// Valores privados conocidos en este equipo: se buscan, nunca se imprimen.
const privateValues = [".env.local", `${homedir()}/.config/barberturnos/pruebas.env`]
  .filter(existsSync)
  .flatMap((f) => [...readFileSync(f, "utf8").matchAll(/^([A-Z_]*(?:SECRET|PASSWORD)[A-Z_]*)=(.{10,})$/gm)].map((m) => ({ name: m[1], value: m[2].trim() })));
const patterns = [/sb_secret_[A-Za-z0-9_-]{10,}/, /"role":"service_role"/, /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}/, /\b(?:BOOKING_TICKET_SECRET|TURNSTILE_SECRET_KEY)\b/];

const assets = new Set();
const texts = [];
for (const path of ["/", "/login", `/reservar/${slug}`, `/reservar/${slug}/cita`, "/no-existe"]) {
  const r = await fetch(base + path, { redirect: "manual" });
  const html = await r.text();
  texts.push([path, html]);
  // Una redirección no trae HTML que revisar.
  if (r.status >= 300 && r.status < 400) {
    console.log(`      ${path} redirige (${r.status})`);
    continue;
  }
  const h = r.headers;
  const nonce = h.get("content-security-policy")?.match(/'nonce-([^']+)'/)?.[1];
  const scripts = html.match(/<script\b[^>]*>/g) ?? [];
  check(`${path} responde`, r.status === (path === "/no-existe" ? 404 : 200), String(r.status));
  check(`${path} nonce en todos los scripts`, Boolean(nonce) && scripts.length > 0 && scripts.every((s) => s.includes(`nonce="${nonce}"`)), `${scripts.length} scripts`);
  check(`${path} HSTS, nosniff y DENY`, Boolean(h.get("strict-transport-security")) && h.get("x-content-type-options") === "nosniff" && h.get("x-frame-options") === "DENY");
  for (const m of html.matchAll(/\/_next\/static\/[^"'\\ ]+?\.(?:js|css)/g)) assets.add(m[0]);
}
for (const a of assets) texts.push([a, await (await fetch(base + a)).text()]);
const leaks = texts.flatMap(([where, text]) => [
  ...privateValues.filter((p) => text.includes(p.value)).map((p) => `${p.name} en ${where}`),
  ...patterns.filter((p) => p.test(text)).map((p) => `${p} en ${where}`),
]);
check(`sin secretos en ${texts.length} respuestas`, assets.size > 0 && leaks.length === 0, leaks.join("; "));
for (const path of ["/.env", "/.env.local", "/netlify.toml", "/package.json", "/.git/config", "/.netlify/functions/___netlify-server-handler/.env"]) {
  const r = await fetch(base + path, { redirect: "manual" });
  check(`${path} no se sirve`, r.status !== 200, String(r.status));
}

if (process.argv.includes("--limite")) {
  // 300 por minuto e IP, y hasta 10 s de retraso: se insiste sin pasar de 900 peticiones.
  const start = Date.now();
  let sent = 0;
  let blocked = 0;
  while (sent < 900 && !blocked && Date.now() - start < 60_000) {
    const codes = await Promise.all(Array.from({ length: 20 }, () => fetch(`${base}/sin-acceso`, { redirect: "manual" }).then((r) => r.status)));
    sent += codes.length;
    blocked += codes.filter((c) => c === 429).length;
  }
  check("el límite de peticiones actúa", blocked > 0, `${sent} peticiones en ${Math.round((Date.now() - start) / 1000)} s`);
}
console.log(failed ? `\n${failed} comprobaciones fallidas` : "\nTodo correcto");
process.exit(failed ? 1 : 0);
