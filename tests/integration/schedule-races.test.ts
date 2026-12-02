/**
 * Carreras entre reservas, bloqueos y días especiales. Una transacción de psql queda
 * ABIERTA (retenida) mientras la otra operación llega por la API: así la carrera ocurre
 * siempre, sin depender de la suerte. Solo contra la base LOCAL, con datos ficticios.
 */
import { execFileSync, spawn } from "node:child_process";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { CONSENT_VERSION, SLUG, testTicket } from "./helpers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SHOP_ID = "22222222-2222-4222-8222-222222222222";
const STAFF_ID = "33333333-3333-4333-8333-333333333333";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const PSQL = ["exec", "-i", "supabase_db_barber", "psql", "-U", "postgres", "-tAq", "-v", "ON_ERROR_STOP=1"];
const NAME = "Carrera Agenda";

const sql = (query: string) => execFileSync("docker", PSQL, { input: query, encoding: "utf8" }).trim();

/** Ejecuta la consulta y deja la transacción abierta `ms` antes de confirmar. */
async function hold(query: string, ms = 1200) {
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

/** Jueves dentro de dos semanas: laborable y siempre dentro de la ventana de 30 días. */
const date = (() => {
  const d = new Date(Date.now() + 14 * 86_400_000);
  d.setUTCDate(d.getUTCDate() + ((4 - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
})();
const at = (hhmm: string) => `${date}T${hhmm}:00-05:00`;

let seq = 0;
const phone = () => `+57312${String(Date.now() % 10_000).padStart(4, "0")}${String(++seq).padStart(3, "0")}`;
const client = () => createClient(url!, key!, { auth: { persistSession: false } });

describe.skipIf(!url || !key)("Agenda: carreras con bloqueos y días especiales", () => {
  let admin: SupabaseClient;
  let serviceId: string;

  const book = (hhmm: string) =>
    client().rpc("create_booking_with_ticket", {
      p_ticket: testTicket(),
      p_consent_version: CONSENT_VERSION,
      p_slug: SLUG,
      p_service_id: serviceId,
      p_starts_at: at(hhmm),
      p_customer_name: NAME,
      p_customer_phone: phone(),
    });
  const bookSql = (hhmm: string) =>
    `select create_public_booking('${SLUG}', '${serviceId}', '${at(hhmm)}', '${NAME}', '${phone()}') is not null`;
  const block = (from: string, to: string, staff: string | null = STAFF_ID) =>
    admin.rpc("admin_create_time_block", {
      p_barbershop_id: SHOP_ID, p_staff_id: staff, p_starts_at: at(from), p_ends_at: at(to), p_reason: NAME,
    });
  const activeBetween = (from: string, to: string) =>
    Number(sql(`select count(*) from bookings where barbershop_id = '${SHOP_ID}' and status in ('pending','confirmed')
      and starts_at < '${at(to)}' and ends_at > '${at(from)}'`));

  const clean = () =>
    sql(`delete from time_blocks where reason = '${NAME}';
      delete from schedule_overrides where barbershop_id = '${SHOP_ID}' and date = '${date}';
      delete from bookings where customer_id in (select id from customers where full_name = '${NAME}');
      delete from customers where full_name = '${NAME}';`);

  beforeAll(async () => {
    expect(url, "Estas pruebas solo pueden ejecutarse en local").toMatch(/^http:\/\/(127\.0\.0\.1|localhost):/);
    admin = client();
    const { error } = await admin.auth.signInWithPassword({
      email: "admin@barberia.local", password: "barberia-local-123", options: { captchaToken: "XXXX.DUMMY.TOKEN.XXXX" },
    });
    expect(error).toBeNull();
    serviceId = sql(`select id from services where barbershop_id = '${SHOP_ID}' and name = 'Corte tradicional'`);
  });
  beforeEach(clean);
  afterAll(clean);

  it("una reserva que se está guardando no se le escapa a un bloqueo (escritura directa en la tabla)", async () => {
    const held = await hold(bookSql("10:00"));
    const inserted = await admin.from("time_blocks")
      .insert({ barbershop_id: SHOP_ID, staff_id: STAFF_ID, starts_at: at("09:00"), ends_at: at("12:00"), reason: NAME });
    expect(inserted.error).toBeNull();
    expect(activeBetween("09:00", "12:00")).toBe(1);
    await held.done;
  });

  it("…y la función de bloqueos la cuenta, también al bloquear toda la barbería", async () => {
    for (const [staff, from, to] of [[STAFF_ID, "09:00", "11:00"], [null, "14:00", "16:00"]] as const) {
      const held = await hold(bookSql(from));
      const { data, error } = await block(from, to, staff);
      expect(error).toBeNull();
      expect((data as { overlapping: number }).overlapping).toBe(1);
      await held.done;
    }
  });

  it("no se confirma una reserva dentro de un bloqueo que se está guardando", async () => {
    for (const [staff, hour] of [[`'${STAFF_ID}'`, "10:00"], ["null", "15:00"]]) {
      const held = await hold(`insert into time_blocks (barbershop_id, staff_id, starts_at, ends_at, reason)
        values ('${SHOP_ID}', ${staff}, '${at(hour)}', '${at(hour.replace(":00", ":45"))}', '${NAME}')`);
      const result = await book(hour);
      await held.done;
      expect(result.error?.message).toBe("slot_unavailable");
    }
    expect(activeBetween("09:00", "19:00")).toBe(0);
  });

  it("tampoco si un bloqueo existente se está moviendo encima", async () => {
    const created = await block("16:00", "17:00");
    const id = (created.data as { id: string }).id;
    const held = await hold(`update time_blocks set starts_at = '${at("10:00")}', ends_at = '${at("11:00")}' where id = '${id}'`);
    const result = await book("10:00");
    await held.done;
    expect(result.error?.message).toBe("slot_unavailable");
  });

  it("no se confirma una reserva en un día que se está cerrando, y cerrar cuenta la que se está guardando", async () => {
    const set = `select set_config('request.jwt.claims', '{"sub":"${USER_ID}","role":"authenticated"}', true);
      select admin_set_schedule_override('${SHOP_ID}', '${date}', true, null, null, '${NAME}')`;
    const closing = await hold(set);
    const late = await book("10:00");
    await closing.done;
    expect(late.error?.message).toBe("slot_unavailable");

    clean();
    const saving = await hold(bookSql("10:00"));
    const { data, error } = await admin.rpc("admin_set_schedule_override", {
      p_barbershop_id: SHOP_ID, p_date: date, p_is_closed: true, p_start_time: null, p_end_time: null, p_reason: NAME,
    });
    await saving.done;
    expect(error).toBeNull();
    expect(data).toBe(1);
  });

  it("8 reemplazos simultáneos del mismo día dejan una sola fila", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        admin.rpc("admin_set_schedule_override", {
          p_barbershop_id: SHOP_ID, p_date: date, p_is_closed: i % 2 === 0,
          p_start_time: i % 2 ? "10:00" : null, p_end_time: i % 2 ? "12:00" : null, p_reason: `${NAME} ${i}`,
        }),
      ),
    );
    expect(results.map((r) => r.error)).toEqual(results.map(() => null));
    expect(sql(`select count(*) from schedule_overrides where barbershop_id = '${SHOP_ID}' and date = '${date}'`)).toBe("1");
  });

  it("20 rondas de reservas y bloqueo a la vez: toda cita dentro del bloqueo fue informada y no hay interbloqueos", async () => {
    for (let round = 0; round < 20; round++) {
      clean();
      const [blocked, ...bookings] = await Promise.all([
        block("10:00", "12:00", round % 2 ? STAFF_ID : null),
        ...["09:30", "10:00", "10:30", "11:00", "11:30", "12:00"].map(book),
      ]);
      expect(blocked.error).toBeNull();
      for (const b of bookings) expect([undefined, "slot_unavailable"]).toContain(b.error?.message);
      expect((blocked.data as { overlapping: number }).overlapping).toBe(activeBetween("10:00", "12:00"));
      // Fuera del bloqueo no se pierde nada.
      expect([bookings[0].error, bookings[5].error]).toEqual([null, null]);
    }
  }, 90_000);
});
