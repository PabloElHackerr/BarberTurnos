import { describe, expect, it } from "vitest";

import { bookingFiltersSchema, manualBookingSchema } from "./schemas";

const base = {
  serviceId: "5b2b3c4d-1111-4222-8333-444455556666",
  date: "2026-12-04",
  time: "10:30",
  fullName: "Carlos Pérez",
  phone: "300 123 4567",
};

describe("reserva manual", () => {
  it("acepta datos válidos y deja correo y notas vacíos por defecto", () => {
    const r = manualBookingSchema.parse(base);
    expect(r.email).toBe("");
    expect(r.allowOutsideHours).toBe(false);
  });

  it("rechaza celular inválido y hora mal formada", () => {
    expect(manualBookingSchema.safeParse({ ...base, phone: "123" }).success).toBe(false);
    expect(manualBookingSchema.safeParse({ ...base, time: "25:00" }).success).toBe(false);
  });
});

describe("filtros de la URL", () => {
  it("descarta valores manipulados en lugar de fallar", () => {
    const r = bookingFiltersSchema.parse({ estado: "hackeado", pagina: "-3", reserva: "no-es-uuid", desde: "ayer" });
    expect(r).toEqual({ estado: undefined, pagina: undefined, reserva: undefined, desde: undefined });
  });
});
