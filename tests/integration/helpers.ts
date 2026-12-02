import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

import { signBookingTicket } from "@/features/booking/ticket";

/** Versión vigente del texto de autorización (migración 008). */
export const CONSENT_VERSION = "2026-12-02";

export const SLUG = "barberia-el-estilo";

/** Ticket válido, como el que emite el servidor. Cada uno simula una IP distinta salvo que se indique. */
export function testTicket(overrides: Partial<Parameters<typeof signBookingTicket>[1]> = {}) {
  const secret = process.env.BOOKING_TICKET_SECRET;
  if (!secret) throw new Error("Falta BOOKING_TICKET_SECRET: ejecuta npm run db:secrets");
  return signBookingTicket(secret, { slug: SLUG, ip: `prueba-${randomUUID()}`, ...overrides });
}

export const SHOP_ID = "22222222-2222-4222-8222-222222222222";
export const STAFF_ID = "33333333-3333-4333-8333-333333333333";

const PSQL = ["exec", "-i", "supabase_db_barber", "psql", "-U", "postgres", "-tAq", "-v", "ON_ERROR_STOP=1"];

/** Consulta directa a la base LOCAL (docker): nunca puede apuntar a otra. */
export const sql = (query: string) => execFileSync("docker", PSQL, { input: query, encoding: "utf8" }).trim();

/** Ejecuta la consulta y deja la transacción abierta `ms` antes de confirmar. */
export async function hold(query: string, ms = 1200) {
  const child = spawn("docker", PSQL);
  let out = "";
  let err = "";
  child.stderr.on("data", (d) => (err += d));
  const done = new Promise<void>((resolve, reject) =>
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(err)))),
  );
  const ready = new Promise<void>((resolve) =>
    child.stdout.on("data", (d) => {
      out += d;
      if (out.includes("RETENIDA")) resolve();
    }),
  );
  child.stdin.end(`begin; ${query}; \\echo RETENIDA\nselect pg_sleep(${ms / 1000}); commit;`);
  await Promise.race([ready, done]);
  return { done };
}

/** Cliente nuevo, como otro navegador. Solo admite Supabase local. */
export function newClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error("Estas pruebas solo pueden ejecutarse en local");
  return createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
}

export async function adminClient() {
  const client = newClient();
  const { error } = await client.auth.signInWithPassword({
    email: "admin@barberia.local", password: "barberia-local-123", options: { captchaToken: "XXXX.DUMMY.TOKEN.XXXX" },
  });
  if (error) throw error;
  return client;
}

/** Borra las citas y los clientes ficticios creados con ese nombre. */
export const deleteBookingsOf = (name: string) =>
  sql(`delete from bookings where customer_id in (select id from customers where full_name = '${name}');
       delete from customers where full_name = '${name}';`);

let seq = 0;
export const uniquePhone = () => `+57312${String(Date.now() % 10_000).padStart(4, "0")}${String(++seq).padStart(3, "0")}`;

/** Citas activas que se cruzan entre sí (contando el margen). Debe ser siempre 0. */
export const overlaps = () =>
  Number(sql(`select count(*) from bookings a join bookings b on a.staff_id = b.staff_id and a.id < b.id
    where a.status in ('pending','confirmed') and b.status in ('pending','confirmed')
      and tstzrange(a.starts_at, a.blocked_until) && tstzrange(b.starts_at, b.blocked_until)`));
