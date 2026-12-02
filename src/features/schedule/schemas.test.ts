import { describe, expect, it } from "vitest";

import { blockSchema, overrideSchema, weeklyHoursSchema } from "./schemas";

describe("horario semanal", () => {
  it("acepta jornada partida con descanso", () => {
    const r = weeklyHoursSchema.safeParse([
      { weekday: 1, start_time: "09:00", end_time: "13:00" },
      { weekday: 1, start_time: "14:00", end_time: "19:00" },
    ]);
    expect(r.success).toBe(true);
  });

  it("rechaza tramos solapados el mismo día y cierres antes de la apertura", () => {
    expect(
      weeklyHoursSchema.safeParse([
        { weekday: 2, start_time: "09:00", end_time: "13:00" },
        { weekday: 2, start_time: "12:00", end_time: "15:00" },
      ]).success,
    ).toBe(false);
    expect(weeklyHoursSchema.safeParse([{ weekday: 3, start_time: "15:00", end_time: "09:00" }]).success).toBe(false);
  });

  it("tramos iguales en días distintos no se consideran solapados", () => {
    expect(
      weeklyHoursSchema.safeParse([
        { weekday: 1, start_time: "09:00", end_time: "18:00" },
        { weekday: 2, start_time: "09:00", end_time: "18:00" },
      ]).success,
    ).toBe(true);
  });
});

describe("días especiales y bloqueos", () => {
  it("un día cerrado no necesita horas; uno abierto sí", () => {
    expect(overrideSchema.safeParse({ date: "2026-12-25", isClosed: true }).success).toBe(true);
    expect(overrideSchema.safeParse({ date: "2026-12-24", isClosed: false }).success).toBe(false);
    expect(overrideSchema.safeParse({ date: "2026-12-24", isClosed: false, startTime: "09:00", endTime: "13:00" }).success).toBe(true);
  });

  it("bloqueo por horas exige fin posterior al inicio; varios días exige orden", () => {
    expect(blockSchema.safeParse({ date: "2026-12-10", allDay: false, startTime: "14:00", endTime: "16:00" }).success).toBe(true);
    expect(blockSchema.safeParse({ date: "2026-12-10", allDay: false, startTime: "16:00", endTime: "14:00" }).success).toBe(false);
    expect(blockSchema.safeParse({ date: "2026-12-10", endDate: "2026-12-08", allDay: true }).success).toBe(false);
  });
});
