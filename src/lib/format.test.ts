import { describe, expect, it } from "vitest";

import { formatCurrency, formatDuration, formatTime } from "./format";

describe("formatCurrency", () => {
  it("muestra pesos colombianos sin decimales", () => {
    expect(formatCurrency(25000).replace(/\s/g, " ")).toBe("$ 25.000");
  });
});

describe("formatDuration", () => {
  it("formatea minutos y horas", () => {
    expect(formatDuration(30)).toBe("30 min");
    expect(formatDuration(60)).toBe("1 h");
    expect(formatDuration(90)).toBe("1 h 30 min");
  });
});

describe("formatTime", () => {
  it("muestra la hora en la zona de la barbería y no en la del servidor", () => {
    // 15:00 UTC = 10:00 en Bogotá (UTC-5, sin horario de verano)
    expect(formatTime("2026-12-02T15:00:00Z", "America/Bogota")).toBe("10:00 a. m.");
  });
});

import { formatClock, formatMinutesSpan } from "./format";

describe("formatClock y formatMinutesSpan", () => {
  it("formatea horas de reloj en estilo colombiano", () => {
    expect(formatClock("09:00")).toBe("9:00 a. m.");
    expect(formatClock("19:30")).toBe("7:30 p. m.");
  });
  it("expresa plazos en lenguaje natural", () => {
    expect(formatMinutesSpan(30)).toBe("30 minutos");
    expect(formatMinutesSpan(120)).toBe("2 horas");
    expect(formatMinutesSpan(1440)).toBe("1 día");
  });
});
