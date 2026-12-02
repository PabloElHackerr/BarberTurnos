import { describe, expect, it } from "vitest";

import { addDaysYmd, utcToZoned, zonedDayRange, zonedToUtcIso } from "./dates";

describe("fechas en la zona de la barbería", () => {
  it("convierte hora de Bogotá a UTC y de vuelta", () => {
    expect(zonedToUtcIso("2026-12-04", "10:30", "America/Bogota")).toBe("2026-12-04T15:30:00.000Z");
    expect(utcToZoned("2026-12-04T15:30:00.000Z", "America/Bogota")).toEqual({ ymd: "2026-12-04", hhmm: "10:30" });
  });

  it("una cita a las 8 p. m. en Bogotá pertenece a ese día aunque en UTC sea el siguiente", () => {
    expect(utcToZoned("2026-12-05T01:00:00.000Z", "America/Bogota").ymd).toBe("2026-12-04");
  });

  it("rango de un día local y suma de días cruzando mes", () => {
    expect(zonedDayRange("2026-12-04", "2026-12-05", "America/Bogota")).toEqual({
      from: "2026-12-04T05:00:00.000Z",
      to: "2026-12-05T05:00:00.000Z",
    });
    expect(addDaysYmd("2026-12-31", 1)).toBe("2027-01-01");
  });
});
