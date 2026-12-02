import { describe, expect, it } from "vitest";

import { manualBookingSchema } from "@/features/appointments/schemas";
import { customerDetailsSchema } from "@/features/booking/schemas";
import { blockSchema, overrideSchema } from "@/features/schedule/schemas";
import { serviceSchema } from "@/features/services/schemas";
import { shopProfileSchema } from "@/features/settings/schemas";

import { LIMITS, charLength } from "./limits";

const manual = {
  serviceId: "11111111-1111-4111-8111-111111111111",
  date: "2026-12-10",
  time: "23:45",
  fullName: "Ana",
  phone: "3001234567",
};
const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

describe("límites de los formularios", () => {
  it("cuenta los emojis como PostgreSQL", () => {
    expect(charLength("💈💈")).toBe(2);
    expect(ok(serviceSchema, { name: "💈", price: 1, durationMin: 30 })).toBe(false); // un carácter para la base
    expect(ok(serviceSchema, { name: "💈".repeat(80), price: 1, durationMin: 30 })).toBe(true);
    expect(ok(serviceSchema, { name: "💈".repeat(81), price: 1, durationMin: 30 })).toBe(false);
  });

  it("nombres: de 2 a 120 caracteres en la reserva pública y en la manual", () => {
    for (const [name, expected] of [["A", false], [" A ", false], ["Al", true], ["a".repeat(120), true], ["a".repeat(121), false]] as const) {
      expect(ok(manualBookingSchema, { ...manual, fullName: name }), `manual ${name.length}`).toBe(expected);
      expect(ok(customerDetailsSchema, { fullName: name, phone: "3001234567" }), `pública ${name.length}`).toBe(expected);
    }
  });

  it("notas internas: 2000, también al crear la reserva", () => {
    expect(ok(manualBookingSchema, { ...manual, internalNotes: "n".repeat(2000) })).toBe(true);
    expect(ok(manualBookingSchema, { ...manual, internalNotes: "n".repeat(2001) })).toBe(false);
  });

  it("correos: ignora espacios y mayúsculas, rechaza los inválidos y los de más de 254", () => {
    expect(shopProfileSchema.parse({ name: "Uno", email: " Hola@Barberia.CO " }).email).toBe("hola@barberia.co");
    expect(ok(shopProfileSchema, { name: "Uno", email: "hola@" })).toBe(false);
    expect(ok(shopProfileSchema, { name: "Uno", email: `a@${"b".repeat(250)}.co` })).toBe(false);
  });

  it("cerca de medianoche: hasta 23:59 vale; 24:00 o cruzar de día, no", () => {
    const day = { date: "2026-12-10", isClosed: false, startTime: "20:00" };
    expect(ok(overrideSchema, { ...day, endTime: "23:59" })).toBe(true);
    expect(ok(overrideSchema, { ...day, endTime: "24:00" })).toBe(false);
    expect(ok(overrideSchema, { ...day, endTime: "01:00" })).toBe(false);
    expect(ok(blockSchema, { date: "2026-12-10", allDay: false, startTime: "23:30", endTime: "00:30" })).toBe(false);
  });

  it("bloqueos de varios días: hasta 366", () => {
    expect(LIMITS.blockDays).toBe(366);
    expect(ok(blockSchema, { date: "2026-01-01", endDate: "2027-01-01", allDay: true })).toBe(true); // 366 días
    expect(ok(blockSchema, { date: "2026-01-01", endDate: "2027-01-02", allDay: true })).toBe(false);
  });
});
