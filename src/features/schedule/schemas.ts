import { z } from "zod";

import { LIMITS, textUpTo } from "@/lib/limits";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora no válida");
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige una fecha");

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export const weeklyHoursSchema = z
  .array(z.object({ weekday: z.number().int().min(0).max(6), start_time: hhmm, end_time: hhmm }))
  .max(50)
  .superRefine((hours, ctx) => {
    hours.forEach((h, i) => {
      if (toMinutes(h.end_time) <= toMinutes(h.start_time)) {
        ctx.addIssue({ code: "custom", message: "La hora de cierre debe ser posterior a la de apertura.", path: [i] });
      }
    });
    for (let d = 0; d < 7; d++) {
      const day = hours.filter((h) => h.weekday === d).sort((a, b) => a.start_time.localeCompare(b.start_time));
      for (let i = 1; i < day.length; i++) {
        if (toMinutes(day[i].start_time) < toMinutes(day[i - 1].end_time)) {
          ctx.addIssue({ code: "custom", message: "Hay tramos que se solapan en el mismo día.", path: [d] });
        }
      }
    }
  });
export type WeeklyHoursInput = z.infer<typeof weeklyHoursSchema>;

export const overrideSchema = z
  .object({
    date: ymd,
    isClosed: z.boolean(),
    startTime: hhmm.optional(),
    endTime: hhmm.optional(),
    reason: textUpTo(LIMITS.scheduleReason).default(""),
  })
  .refine((o) => o.isClosed || (o.startTime && o.endTime && toMinutes(o.endTime) > toMinutes(o.startTime)), {
    message: "Indica un horario válido o marca el día como cerrado.",
  });
export type OverrideInput = z.input<typeof overrideSchema>;

export const blockSchema = z
  .object({
    date: ymd,
    endDate: ymd.optional(),
    allDay: z.boolean(),
    startTime: hhmm.optional(),
    endTime: hhmm.optional(),
    reason: textUpTo(LIMITS.scheduleReason).default(""),
  })
  .refine((b) => b.allDay || (b.startTime && b.endTime && toMinutes(b.endTime) > toMinutes(b.startTime)), {
    message: "La hora final debe ser posterior a la inicial.",
  })
  .refine((b) => !b.endDate || b.endDate >= b.date, { message: "La fecha final no puede ser anterior a la inicial." })
  .refine((b) => !b.endDate || (Date.parse(b.endDate) - Date.parse(b.date)) / 86_400_000 < LIMITS.blockDays, {
    message: `Un bloqueo puede durar máximo ${LIMITS.blockDays} días.`,
  });
export type BlockInput = z.input<typeof blockSchema>;
