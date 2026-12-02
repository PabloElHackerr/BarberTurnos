/** Modificar y cancelar citas: casos normales, rechazos y carreras. Supabase local y datos ficticios. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { CONSENT_VERSION, SHOP_ID, SLUG, adminClient, deleteBookingsOf, newClient, overlaps, sql, testTicket, uniquePhone } from "./helpers";

const NAME = "Prueba Cambios";
/** Miércoles dentro de dos semanas. */
const date = (() => {
  const d = new Date(Date.now() + 14 * 86_400_000);
  d.setUTCDate(d.getUTCDate() + ((3 - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
})();
const at = (hhmm: string, day = date) => `${day}T${hhmm}:00-05:00`;
type Created = { id: string; cancel_token: string };

describe.skipIf(!process.env.NEXT_PUBLIC_SUPABASE_URL)("Modificaciones y cancelaciones (Supabase local)", () => {
  let admin: SupabaseClient;
  let services: Record<string, string>;

  beforeAll(async () => {
    admin = await adminClient();
    services = JSON.parse(sql(`select json_object_agg(name, id) from services where barbershop_id = '${SHOP_ID}' and archived_at is null`));
  });
  beforeEach(() => void deleteBookingsOf(NAME));
  afterAll(() => void deleteBookingsOf(NAME));

  const create = async (hhmm: string, service = "Corte tradicional", day = date) => {
    const { data, error } = await admin.rpc("admin_create_booking", {
      p_barbershop_id: SHOP_ID, p_service_id: services[service], p_starts_at: at(hhmm, day),
      p_customer_name: NAME, p_customer_phone: uniquePhone(),
    });
    expect(error).toBeNull();
    return data as Created;
  };
  const move = (id: string, hhmm: string, extra: object = {}) =>
    admin.rpc("admin_reschedule_booking", { p_booking_id: id, p_starts_at: at(hhmm), ...extra });
  const status = (id: string, value: string) => admin.rpc("admin_update_booking_status", { p_booking_id: id, p_status: value });
  const cancelAsCustomer = (token: string) => newClient().rpc("cancel_booking_by_token", { p_token: token });
  const book = (hhmm: string, service = "Corte tradicional") =>
    newClient().rpc("create_booking_with_ticket", {
      p_ticket: testTicket(), p_consent_version: CONSENT_VERSION, p_slug: SLUG, p_service_id: services[service],
      p_starts_at: at(hhmm), p_customer_name: NAME, p_customer_phone: uniquePhone(),
    });
  const row = (id: string) =>
    sql(`select to_char(starts_at at time zone 'America/Bogota','HH24:MI') || '-' || to_char(ends_at at time zone 'America/Bogota','HH24:MI')
      || ' ' || service_name || ' ' || price::int || ' ' || status from bookings where id = '${id}'`);

  it("mover a una hora ocupada se rechaza y la cita queda como estaba, también con «Fuera del horario»", async () => {
    const [a] = [await create("09:00"), await create("10:00")];
    expect((await move(a.id, "09:45")).error?.message).toBe("slot_unavailable");
    expect((await move(a.id, "10:15", { p_allow_outside_hours: true })).error?.message).toBe("slot_unavailable");
    expect(row(a.id)).toBe("09:00-09:30 Corte tradicional 25000 confirmed");
  });

  it("mover un poco, encima de su propio horario, sí se puede", async () => {
    const a = await create("09:00");
    expect((await move(a.id, "09:15")).error).toBeNull();
    expect(row(a.id)).toContain("09:15-09:45");
  });

  it("fuera del horario o en el descanso: solo si se pide expresamente", async () => {
    const a = await create("09:00");
    for (const h of ["07:00", "12:45", "13:30", "18:45"]) expect((await move(a.id, h)).error?.message).toBe("slot_unavailable");
    expect((await move(a.id, "19:30", { p_allow_outside_hours: true })).error).toBeNull();
  });

  it("cambiar el servicio actualiza nombre, precio y duración; si ya no cabe, no cambia nada", async () => {
    const a = await create("09:00");
    await create("10:00", "Corte degradado");
    expect((await move(a.id, "09:15", { p_service_id: services["Corte y barba"] })).error?.message).toBe("slot_unavailable");
    expect(row(a.id)).toBe("09:00-09:30 Corte tradicional 25000 confirmed");
    expect((await move(a.id, "09:00", { p_service_id: services["Corte y barba"] })).error).toBeNull();
    expect(row(a.id)).toBe("09:00-10:00 Corte y barba 40000 confirmed");
  });

  it("queda en el historial, y el enlace del cliente muestra la hora nueva", async () => {
    const a = await create("09:00");
    await move(a.id, "11:00");
    const event = JSON.parse(sql(`select data from booking_events where booking_id = '${a.id}' and event_type = 'rescheduled'`));
    expect(Date.parse(event.from.starts_at)).toBe(Date.parse(at("09:00")));
    expect(Date.parse(event.to.starts_at)).toBe(Date.parse(at("11:00")));
    const seen = await newClient().rpc("get_booking_by_token", { p_token: a.cancel_token });
    expect(Date.parse((seen.data as { starts_at: string }).starts_at)).toBe(Date.parse(at("11:00")));
  });

  it("una cita cancelada, atendida o sin asistencia no se mueve", async () => {
    const cancelled = await create("09:00");
    await status(cancelled.id, "cancelled");
    const past = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
    const { data } = await admin.rpc("admin_create_booking", {
      p_barbershop_id: SHOP_ID, p_service_id: services["Corte tradicional"], p_starts_at: at("03:00", past),
      p_customer_name: NAME, p_customer_phone: uniquePhone(), p_allow_outside_hours: true,
    });
    const closed = data as Created;
    for (const s of ["no_show", "completed"]) {
      expect((await status(closed.id, s)).error).toBeNull();
      expect((await move(closed.id, "16:00")).error?.message).toBe("booking_not_active");
    }
    expect((await move(cancelled.id, "16:00")).error?.message).toBe("booking_not_active");
  });

  it("cambiar precio, duración o nombre del servicio no toca las citas hechas, y mover la cita conserva lo pactado", async () => {
    const a = await create("09:00", "Arreglo de barba");
    const id = services["Arreglo de barba"];
    try {
      expect((await admin.from("services").update({ price: 99000, duration_min: 45, name: "Barba nueva" }).eq("id", id)).error).toBeNull();
      expect(row(a.id)).toBe("09:00-09:20 Arreglo de barba 15000 confirmed");
      await move(a.id, "11:00");
      expect(row(a.id)).toBe("11:00-11:20 Arreglo de barba 15000 confirmed");
      const b = await book("15:00", "Arreglo de barba");
      expect(row((b.data as Created).id)).toBe("15:00-15:45 Barba nueva 99000 confirmed");
    } finally {
      await admin.from("services").update({ price: 15000, duration_min: 20, name: "Arreglo de barba" }).eq("id", id);
    }
  });

  it("la barbería puede desactivar la cancelación del cliente", async () => {
    const a = await create("09:00");
    try {
      await admin.from("barbershops").update({ allow_customer_cancellation: false }).eq("id", SHOP_ID);
      expect((await cancelAsCustomer(a.cancel_token)).error?.message).toBe("cancellation_not_allowed");
    } finally {
      await admin.from("barbershops").update({ allow_customer_cancellation: true }).eq("id", SHOP_ID);
    }
    expect((await cancelAsCustomer(a.cancel_token)).error).toBeNull();
  });

  describe("carreras, 20 rondas cada una", () => {
    const rounds = async (fn: () => Promise<void>) => {
      for (let i = 0; i < 20; i++) {
        deleteBookingsOf(NAME);
        await fn();
        expect(overlaps()).toBe(0);
      }
    };

    it("dos citas movidas a la misma hora, y una reserva pública a esa hora: gana exactamente una", () =>
      rounds(async () => {
        const [a, b] = [await create("09:00"), await create("10:00")];
        const results = await Promise.all([move(a.id, "15:00"), move(b.id, "15:00"), book("15:00")]);
        expect(results.filter((r) => !r.error)).toHaveLength(1);
        expect(results.filter((r) => r.error?.message === "slot_unavailable")).toHaveLength(2);
      }), 90_000);

    it("intercambiar dos citas a la vez no bloquea la base ni las cruza", () =>
      rounds(async () => {
        const [a, b] = [await create("09:00"), await create("10:00")];
        const results = await Promise.all([move(a.id, "10:00"), move(b.id, "09:00")]);
        for (const r of results) expect([undefined, "slot_unavailable"]).toContain(r.error?.message);
      }), 90_000);

    it("el cliente toca varias veces y el barbero cancela a la vez: se cancela una sola vez", () =>
      rounds(async () => {
        const a = await create("09:00");
        const results = await Promise.all([
          status(a.id, "cancelled"), ...Array.from({ length: 4 }, () => cancelAsCustomer(a.cancel_token)),
        ]);
        expect(results.filter((r) => !r.error)).toHaveLength(1);
        expect(sql(`select count(*) from booking_events where booking_id = '${a.id}' and (event_type = 'cancelled' or data->>'to' = 'cancelled')`)).toBe("1");
      }), 90_000);

    it("cancelar y mover a la vez nunca deja una cita cancelada ocupando la hora", () =>
      rounds(async () => {
        const a = await create("09:00");
        const [cancelled, moved] = await Promise.all([cancelAsCustomer(a.cancel_token), move(a.id, "15:00")]);
        expect(cancelled.error).toBeNull();
        expect([undefined, "booking_not_active"]).toContain(moved.error?.message);
        expect(row(a.id)).toContain("cancelled");
        expect((await book("15:00")).error).toBeNull();
      }), 90_000);

    it("servicios de 15, 20, 30, 45 y 60 min que se cruzan", () =>
      rounds(async () => {
        const results = await Promise.all([
          book("09:00", "Corte y barba"), book("09:15", "Corte degradado"), book("09:30"), book("09:45", "Arreglo de barba"),
          book("09:15", "Cejas"), book("10:00", "Corte degradado"), book("10:15", "Cejas"),
        ]);
        expect(results.some((r) => !r.error)).toBe(true);
        for (const r of results) expect([undefined, "slot_unavailable"]).toContain(r.error?.message);
      }), 90_000);
  });
});
