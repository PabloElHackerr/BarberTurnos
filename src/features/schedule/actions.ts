"use server";

import { revalidatePath } from "next/cache";

import { adminError, invalid, type AdminResult } from "@/features/admin/result";
import { canManage, requireAdminContext } from "@/features/auth/session";
import { addDaysYmd, todayYmd, zonedToUtcIso } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

import { blockSchema, overrideSchema, weeklyHoursSchema, type BlockInput, type OverrideInput } from "./schemas";

const forbidden = () => invalid("Solo el dueño o un administrador puede cambiar esto.");

function refresh() {
  revalidatePath("/admin", "layout");
}

/** Reemplaza el horario semanal completo de forma atómica (función de BD). */
export async function saveWeeklyHoursAction(input: unknown): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  if (!ctx.staffId) return invalid("No hay un barbero activo configurado.");
  const parsed = weeklyHoursSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_weekly_hours", { p_staff_id: ctx.staffId, p_hours: parsed.data });
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}

/** Día especial para toda la barbería: cerrado (festivo, vacaciones) u horario distinto. */
export async function saveOverrideAction(input: OverrideInput): Promise<AdminResult<{ affected: number }>> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  const parsed = overrideSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  const o = parsed.data;
  if (o.date < todayYmd(ctx.shop.timezone)) return invalid("La fecha ya pasó.");

  const supabase = await createClient();
  // Un solo ajuste por fecha: el nuevo reemplaza al anterior.
  const del = await supabase
    .from("schedule_overrides")
    .delete()
    .eq("barbershop_id", ctx.shop.id)
    .is("staff_id", null)
    .eq("date", o.date);
  if (del.error) return adminError(del.error);

  const { error } = await supabase.from("schedule_overrides").insert({
    barbershop_id: ctx.shop.id,
    date: o.date,
    is_closed: o.isClosed,
    start_time: o.isClosed ? null : o.startTime,
    end_time: o.isClosed ? null : o.endTime,
    reason: o.reason || null,
  });
  if (error) return adminError(error);

  // Citas ya reservadas que quedan fuera del nuevo horario (no se cancelan solas).
  const tz = ctx.shop.timezone;
  const { data: dayBookings } = await supabase
    .from("bookings")
    .select("starts_at, ends_at")
    .eq("barbershop_id", ctx.shop.id)
    .in("status", ["pending", "confirmed"])
    .gte("starts_at", zonedToUtcIso(o.date, "00:00", tz))
    .lt("starts_at", zonedToUtcIso(addDaysYmd(o.date, 1), "00:00", tz));
  const open = o.isClosed ? null : { from: zonedToUtcIso(o.date, o.startTime!, tz), to: zonedToUtcIso(o.date, o.endTime!, tz) };
  const affected = (dayBookings ?? []).filter(
    (b) => !open || new Date(b.starts_at) < new Date(open.from) || new Date(b.ends_at) > new Date(open.to),
  ).length;

  refresh();
  return { ok: true, data: { affected } };
}

export async function deleteOverrideAction(input: { id: string }): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  const supabase = await createClient();
  const { error } = await supabase.from("schedule_overrides").delete().eq("id", input.id).eq("barbershop_id", ctx.shop.id);
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}

/**
 * Bloqueo de tiempo ("cita médica de 2 a 4"). Desde ese momento los clientes ven
 * esas horas como no disponibles. Las reservas que ya existían en ese rango NO se
 * cancelan solas: se informa cuántas hay para que el barbero decida.
 */
export async function createBlockAction(input: BlockInput): Promise<AdminResult<{ overlapping: number }>> {
  const ctx = await requireAdminContext();
  const parsed = blockSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  const b = parsed.data;
  const tz = ctx.shop.timezone;
  const endDate = b.endDate ?? b.date;

  const startsAt = b.allDay ? zonedToUtcIso(b.date, "00:00", tz) : zonedToUtcIso(b.date, b.startTime!, tz);
  const endsAt = b.allDay ? zonedToUtcIso(addDaysYmd(endDate, 1), "00:00", tz) : zonedToUtcIso(b.date, b.endTime!, tz);
  if (new Date(endsAt).getTime() <= Date.now()) return invalid("Ese horario ya pasó.");

  const supabase = await createClient();
  const { error } = await supabase.from("time_blocks").insert({
    barbershop_id: ctx.shop.id,
    staff_id: ctx.staffId,
    starts_at: startsAt,
    ends_at: endsAt,
    reason: b.reason || null,
    created_by: ctx.user.id,
  });
  if (error) return adminError(error);

  const { count } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("barbershop_id", ctx.shop.id)
    .in("status", ["pending", "confirmed"])
    .lt("starts_at", endsAt)
    .gt("ends_at", startsAt);

  refresh();
  return { ok: true, data: { overlapping: count ?? 0 } };
}

export async function deleteBlockAction(input: { id: string }): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  const supabase = await createClient();
  const { error } = await supabase.from("time_blocks").delete().eq("id", input.id).eq("barbershop_id", ctx.shop.id);
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}
