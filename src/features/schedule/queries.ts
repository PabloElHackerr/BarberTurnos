import "server-only";

import type { AdminContext } from "@/features/auth/session";
import { todayYmd, zonedToUtcIso } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type WorkingHour = { id: string; weekday: number; start_time: string; end_time: string };
export type ScheduleOverride = {
  id: string;
  date: string;
  is_closed: boolean;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
};
export type TimeBlock = { id: string; starts_at: string; ends_at: string; reason: string | null };

export async function getWeeklyHours(ctx: AdminContext): Promise<WorkingHour[]> {
  if (!ctx.staffId) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("working_hours")
    .select("id, weekday, start_time, end_time")
    .eq("barbershop_id", ctx.shop.id)
    .eq("staff_id", ctx.staffId)
    .order("weekday")
    .order("start_time");
  if (error) throw new Error(error.message);
  return (data ?? []).map((h) => ({ ...h, start_time: h.start_time.slice(0, 5), end_time: h.end_time.slice(0, 5) }));
}

/** Días especiales desde hoy (cierres y horarios distintos). */
export async function getUpcomingOverrides(ctx: AdminContext): Promise<ScheduleOverride[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schedule_overrides")
    .select("id, date, is_closed, start_time, end_time, reason")
    .eq("barbershop_id", ctx.shop.id)
    .gte("date", todayYmd(ctx.shop.timezone))
    .order("date")
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).map((o) => ({
    ...o,
    start_time: o.start_time?.slice(0, 5) ?? null,
    end_time: o.end_time?.slice(0, 5) ?? null,
  }));
}

/** Bloqueos que aún no terminan. */
export async function getUpcomingBlocks(ctx: AdminContext): Promise<TimeBlock[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("time_blocks")
    .select("id, starts_at, ends_at, reason")
    .eq("barbershop_id", ctx.shop.id)
    .gt("ends_at", zonedToUtcIso(todayYmd(ctx.shop.timezone), "00:00", ctx.shop.timezone))
    .order("starts_at")
    .limit(100);
  if (error) throw new Error(error.message);
  return data ?? [];
}
