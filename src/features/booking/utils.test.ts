import { describe, expect, it } from "vitest";

import { summarizeOpeningHours } from "./opening-hours";
import { fromYmd, groupSlotsByPeriod, monthRange, toYmd } from "./utils";
import { bookingErrorMessages, toBookingErrorCode } from "./errors";

const slot = (iso: string) => ({ startsAt: iso, endsAt: iso });

describe("fechas de calendario", () => {
  it("convierte ida y vuelta sin desfases de zona horaria", () => {
    expect(toYmd(fromYmd("2026-12-04"))).toBe("2026-12-04");
  });
  it("calcula el rango del mes visible", () => {
    expect(monthRange(fromYmd("2026-02-10"))).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
});

describe("groupSlotsByPeriod", () => {
  it("agrupa según la hora de Bogotá, no la del navegador", () => {
    const groups = groupSlotsByPeriod(
      [
        slot("2026-12-04T14:00:00Z"), // 9:00 Bogotá
        slot("2026-12-04T19:00:00Z"), // 14:00
        slot("2026-12-04T23:30:00Z"), // 18:30
      ],
      "America/Bogota",
    );
    expect(groups.map((g) => [g.label, g.slots.length])).toEqual([
      ["Mañana", 1],
      ["Tarde", 1],
      ["Noche", 1],
    ]);
  });
});

describe("summarizeOpeningHours", () => {
  it("agrupa días consecutivos con el mismo horario y marca los cerrados", () => {
    const ranges = [1, 2, 3, 4, 5, 6].flatMap((d) => [
      { weekday: d, start_time: "09:00", end_time: "13:00" },
      { weekday: d, start_time: "14:00", end_time: "19:00" },
    ]);
    expect(summarizeOpeningHours(ranges)).toEqual([
      { days: "Lun – Sáb", hours: "9:00 a. m. – 1:00 p. m., 2:00 p. m. – 7:00 p. m.", weekdays: [1, 2, 3, 4, 5, 6] },
      { days: "Dom", hours: "Cerrado", weekdays: [0] },
    ]);
  });
});

describe("errores de negocio", () => {
  it("traduce códigos conocidos y oculta errores técnicos", () => {
    expect(toBookingErrorCode({ message: "slot_unavailable" })).toBe("slot_unavailable");
    expect(toBookingErrorCode({ message: 'relation "x" does not exist' })).toBe("unexpected_error");
    expect(bookingErrorMessages.unexpected_error).not.toMatch(/relation|sql/i);
  });
});
