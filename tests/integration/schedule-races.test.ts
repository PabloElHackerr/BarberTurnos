/**
 * Carreras entre reservas, bloqueos y días especiales. Una transacción de psql queda
 * ABIERTA (retenida) mientras la otra operación llega por la API: así la carrera ocurre
 * siempre, sin depender de la suerte. Solo contra la base LOCAL, con datos ficticios.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { CONSENT_VERSION, SHOP_ID, SLUG, STAFF_ID, adminClient, deleteBookingsOf, hold, newClient, sql, testTicket, uniquePhone as phone } from "./helpers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const USER_ID = "11111111-1111-4111-8111-111111111111";
const NAME = "Carrera Agenda";

/** Jueves dentro de dos semanas: laborable y siempre dentro de la ventana de 30 días. */
const date = (() => {
  const d = new Date(Date.now() + 14 * 86_400_000);
  d.setUTCDate(d.getUTCDate() + ((4 - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
})();
const at = (hhmm: string) => `${date}T${hhmm}:00-05:00`;

describe.skipIf(!url || !key)("Agenda: carreras con bloqueos y días especiales", () => {
  let admin: SupabaseClient;
  let serviceId: string;

  const book = (hhmm: string) =>
    newClient().rpc("create_booking_with_ticket", {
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

  const clean = () => {
    deleteBookingsOf(NAME);
    sql(`delete from time_blocks where reason = '${NAME}';
      delete from schedule_overrides where barbershop_id = '${SHOP_ID}' and date = '${date}'`);
  };

  beforeAll(async () => {
    admin = await adminClient();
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

  describe("horario semanal", () => {
    type Hour = { weekday: number; start_time: string; end_time: string };
    let saved: Hour[];
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const withoutDay = () => saved.filter((h) => h.weekday !== weekday);
    const as = `select set_config('request.jwt.claims', '{"sub":"${USER_ID}","role":"authenticated"}', true)`;
    const save = (hours: Hour[]) => admin.rpc("admin_save_weekly_hours", { p_staff_id: STAFF_ID, p_hours: hours });
    const restore = () => sql(`begin; ${as}; select admin_set_weekly_hours('${STAFF_ID}', '${JSON.stringify(saved)}'); commit;`);

    beforeAll(() => {
      saved = JSON.parse(sql(`select json_agg(json_build_object('weekday', weekday, 'start_time', start_time, 'end_time', end_time))
        from working_hours where staff_id = '${STAFF_ID}'`));
    });
    afterEach(restore);

    it("no se confirma una reserva en un día que se está cerrando", async () => {
      const closing = await hold(`${as}; select admin_set_weekly_hours('${STAFF_ID}', '${JSON.stringify(withoutDay())}')`);
      const late = await book("10:00");
      await closing.done;
      expect(late.error?.message).toBe("slot_unavailable");
    });

    it("tampoco si el tramo se borra directamente en la tabla", async () => {
      const closing = await hold(`delete from working_hours where staff_id = '${STAFF_ID}' and weekday = ${weekday}`);
      const late = await book("10:00");
      await closing.done;
      expect(late.error?.message).toBe("slot_unavailable");
    });

    it("cerrar el día cuenta la reserva que se está guardando", async () => {
      const saving = await hold(bookSql("10:00"));
      const { data, error } = await save(withoutDay());
      await saving.done;
      expect(error).toBeNull();
      expect(data).toBe(1);
    });

    it("20 rondas de reservas y cierre a la vez: toda cita confirmada fue informada y no hay interbloqueos", async () => {
      for (let round = 0; round < 20; round++) {
        clean();
        const [closed, ...bookings] = await Promise.all([save(withoutDay()), ...["09:00", "10:00", "11:00", "15:00"].map(book)]);
        expect(closed.error).toBeNull();
        for (const b of bookings) expect([undefined, "slot_unavailable"]).toContain(b.error?.message);
        expect(closed.data).toBe(activeBetween("00:00", "23:59"));
        restore();
      }
    }, 90_000);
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
