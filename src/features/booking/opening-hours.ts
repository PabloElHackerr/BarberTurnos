import { formatClock, weekdayShort } from "@/lib/format";

import type { OpeningHoursRange } from "./types";

export type OpeningHoursRow = { days: string; hours: string; weekdays: number[] };

/**
 * Agrupa días consecutivos con el mismo horario:
 *   Lun – Sáb  9:00 a. m. – 1:00 p. m., 2:00 – 7:00 p. m.
 *   Dom        Cerrado
 * La semana se muestra empezando en lunes (costumbre en Colombia).
 */
export function summarizeOpeningHours(ranges: OpeningHoursRange[]): OpeningHoursRow[] {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const byDay = new Map<number, string>();
  for (const day of order) {
    const dayRanges = ranges
      .filter((r) => r.weekday === day)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
      .map((r) => `${formatClock(r.start_time)} – ${formatClock(r.end_time)}`);
    byDay.set(day, dayRanges.length ? dayRanges.join(", ") : "Cerrado");
  }

  const rows: OpeningHoursRow[] = [];
  for (const day of order) {
    const hours = byDay.get(day)!;
    const last = rows.at(-1);
    if (last && last.hours === hours) last.weekdays.push(day);
    else rows.push({ days: "", hours, weekdays: [day] });
  }
  for (const row of rows) {
    const first = weekdayShort[row.weekdays[0]];
    const lastDay = weekdayShort[row.weekdays[row.weekdays.length - 1]];
    row.days = row.weekdays.length === 1 ? first : `${first} – ${lastDay}`;
  }
  return rows;
}
