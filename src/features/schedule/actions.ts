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

/** Reemplaza el horario semanal completo de forma atómica e informa cuántas citas quedan fuera (no se cancelan). */
export async function saveWeeklyHoursAction(input: unknown): Promise<AdminResult<{ affected: number }>> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  if (!ctx.staffId) return invalid("No hay un barbero activo configurado.");
  const parsed = weeklyHoursSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);

  const supabase = await createClient();
  const { data: affected, error } = await supabase.rpc("admin_save_weekly_hours", { p_staff_id: ctx.staffId, p_hours: parsed.data });
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: { affected } };
}

/** Día especial para toda la barbería: cerrado (festivo, vacaciones) u horario distinto. */
export async function saveOverrideAction(input: OverrideInput): Promise<AdminResult<{ affected: number }>> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  const parsed = overrideSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  const o = parsed.data;
  if (o.date < todayYmd(ctx.shop.timezone)) return invalid("La fecha ya pasó.");

  // Reemplazo atómico: si falla, sigue vigente el ajuste anterior. Las citas que quedan
  // fuera del horario no se cancelan solas; se informa cuántas hay.
  const supabase = await createClient();
  const { data: affected, error } = await supabase.rpc("admin_set_schedule_override", {
    p_barbershop_id: ctx.shop.id,
    p_date: o.date,
    p_is_closed: o.isClosed,
    p_start_time: o.isClosed ? undefined : o.startTime,
    p_end_time: o.isClosed ? undefined : o.endTime,
    p_reason: o.reason || undefined,
  });
  if (error) return adminError(error);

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
  const { data, error } = await supabase.rpc("admin_create_time_block", {
    p_barbershop_id: ctx.shop.id,
    p_staff_id: ctx.staffId as string, // null = toda la barbería; los tipos generados no lo reflejan
    p_starts_at: startsAt,
    p_ends_at: endsAt,
    p_reason: b.reason || undefined,
  });
  if (error) return adminError(error);

  refresh();
  return { ok: true, data: { overlapping: (data as { overlapping: number }).overlapping } };
}

export async function deleteBlockAction(input: { id: string }): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  const supabase = await createClient();
  const { error } = await supabase.from("time_blocks").delete().eq("id", input.id).eq("barbershop_id", ctx.shop.id);
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}
