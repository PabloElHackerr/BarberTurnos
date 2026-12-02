import "server-only";

import type { AdminContext } from "@/features/auth/session";
import { addDaysYmd, todayYmd, utcToZoned, zonedDayRange } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type DashboardStats = {
  today_total: number;
  today_pending: number;
  upcoming: number;
  month_completed: number;
  month_cancelled: number;
  month_no_show: number;
  month_revenue_completed: number;
  month_revenue_projected: number;
  customers: number;
};

export async function getDashboardStats(ctx: AdminContext) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_dashboard_stats", { p_barbershop_id: ctx.shop.id });
  if (error) throw new Error(error.message);
  return data as unknown as DashboardStats;
}

/** Citas activas por día en los próximos 14 días (hora local de la barbería). */
export async function getNextDaysLoad(ctx: AdminContext, days = 14) {
  const supabase = await createClient();
  const start = todayYmd(ctx.shop.timezone);
  const end = addDaysYmd(start, days);
  const range = zonedDayRange(start, end, ctx.shop.timezone);
  const { data, error } = await supabase
    .from("bookings")
    .select("starts_at")
    .eq("barbershop_id", ctx.shop.id)
    .in("status", ["pending", "confirmed", "completed"])
    .gte("starts_at", range.from)
    .lt("starts_at", range.to);
  if (error) throw new Error(error.message);

  const counts = new Map<string, number>();
  for (const b of data ?? []) {
    const day = utcToZoned(b.starts_at, ctx.shop.timezone).ymd;
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return Array.from({ length: days }, (_, i) => {
    const ymd = addDaysYmd(start, i);
    return { ymd, count: counts.get(ymd) ?? 0 };
  });
}
