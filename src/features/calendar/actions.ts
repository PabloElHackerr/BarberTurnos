"use server";

import { adminError, invalid, type AdminResult } from "@/features/admin/result";
import type { BookingStatus } from "@/features/admin/status";
import { listBookingsInRange } from "@/features/appointments/queries";
import { requireAdminContext } from "@/features/auth/session";
import { addDaysYmd, utcToZoned, zonedToUtcIso } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

/** Fecha/hora "de pared" de la barbería sin desfase: FullCalendar la muestra tal cual. */
function wall(iso: string, timeZone: string) {
  const z = utcToZoned(iso, timeZone);
  return `${z.ymd}T${z.hhmm}:00`;
}

export type CalendarBooking = {
  id: string;
  start: string;
  end: string;
  status: BookingStatus;
  customer: string;
  service: string;
};
export type CalendarBlock = { id: string; start: string; end: string; reason: string | null };
/** Festivo cerrado (sin horas) o día con horario distinto. */
export type CalendarSpecialDay = { id: string; date: string; start: string | null; end: string | null; reason: string | null };

/** Reservas y bloqueos del rango visible (fechas locales, fin exclusivo). Máximo 62 días. */
export async function getCalendarDataAction(input: {
  from: string;
  to: string;
}): Promise<AdminResult<{ bookings: CalendarBooking[]; blocks: CalendarBlock[]; specialDays: CalendarSpecialDay[] }>> {
  const ctx = await requireAdminContext();
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  if (!ymd.test(input.from) || !ymd.test(input.to) || input.to <= input.from || input.to > addDaysYmd(input.from, 62)) {
    return invalid();
  }
  const tz = ctx.shop.timezone;
  const fromIso = zonedToUtcIso(input.from, "00:00", tz);
  const toIso = zonedToUtcIso(input.to, "00:00", tz);

  try {
    const supabase = await createClient();
    const [bookings, blocks, special] = await Promise.all([
      listBookingsInRange(ctx, fromIso, toIso),
      supabase
        .from("time_blocks")
        .select("id, starts_at, ends_at, reason")
        .eq("barbershop_id", ctx.shop.id)
        .lt("starts_at", toIso)
        .gt("ends_at", fromIso),
      supabase
        .from("schedule_overrides")
        .select("id, date, start_time, end_time, reason")
        .eq("barbershop_id", ctx.shop.id)
        .gte("date", input.from)
        .lt("date", input.to),
    ]);
    if (blocks.error) return adminError(blocks.error);
    if (special.error) return adminError(special.error);

    return {
      ok: true,
      data: {
        bookings: bookings.map((b) => ({
          id: b.id,
          start: wall(b.starts_at, tz),
          end: wall(b.ends_at, tz),
          status: b.status,
          customer: b.customer.full_name,
          service: b.service_name,
        })),
        blocks: (blocks.data ?? []).map((b) => ({
          id: b.id,
          start: wall(b.starts_at, tz),
          end: wall(b.ends_at, tz),
          reason: b.reason,
        })),
        specialDays: (special.data ?? []).map((d) => ({
          id: d.id,
          date: d.date,
          start: d.start_time?.slice(0, 5) ?? null,
          end: d.end_time?.slice(0, 5) ?? null,
          reason: d.reason,
        })),
      },
    };
  } catch (error) {
    return adminError(error as Error);
  }
}
