import { TZDate } from "@date-fns/tz";
import { addMonths, endOfMonth, format, startOfMonth } from "date-fns";

import type { AvailableSlot } from "./types";

/** Fecha de calendario (Date local del navegador) → "YYYY-MM-DD". */
export function toYmd(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** "YYYY-MM-DD" → Date a medianoche local (para el calendario). */
export function fromYmd(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Primer y último día del mes visible, como "YYYY-MM-DD". */
export function monthRange(month: Date): { from: string; to: string } {
  return { from: toYmd(startOfMonth(month)), to: toYmd(endOfMonth(month)) };
}

/** "Hoy" en la zona horaria de la barbería, como Date local para el calendario. */
export function todayInTimeZone(timeZone: string): Date {
  const now = new TZDate(Date.now(), timeZone);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function lastBookableMonth(timeZone: string, maxDaysAhead: number): Date {
  const today = todayInTimeZone(timeZone);
  const last = new Date(today);
  last.setDate(today.getDate() + maxDaysAhead);
  return startOfMonth(last.getTime() > addMonths(today, 12).getTime() ? addMonths(today, 12) : last);
}

export type SlotPeriod = "morning" | "afternoon" | "evening";

export const slotPeriodLabels: Record<SlotPeriod, string> = {
  morning: "Mañana",
  afternoon: "Tarde",
  evening: "Noche",
};

/** Agrupa horas en Mañana (<12), Tarde (12–18) y Noche (≥18) según la hora local de la barbería. */
export function groupSlotsByPeriod(slots: AvailableSlot[], timeZone: string) {
  const groups: Record<SlotPeriod, AvailableSlot[]> = { morning: [], afternoon: [], evening: [] };
  for (const slot of slots) {
    const hour = new TZDate(slot.startsAt, timeZone).getHours();
    const period: SlotPeriod = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
    groups[period].push(slot);
  }
  return (Object.keys(groups) as SlotPeriod[])
    .filter((p) => groups[p].length > 0)
    .map((p) => ({ period: p, label: slotPeriodLabels[p], slots: groups[p] }));
}
