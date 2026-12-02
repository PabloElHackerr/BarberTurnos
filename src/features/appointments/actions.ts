"use server";

import { revalidatePath } from "next/cache";

import { appointmentUrl } from "@/config/links";
import { adminError, invalid, type AdminResult } from "@/features/admin/result";
import { requireAdminContext } from "@/features/auth/session";
import { zonedToUtcIso } from "@/lib/dates";
import { publicEnv } from "@/lib/env";
import { normalizePhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";

import {
  manualBookingSchema,
  notesSchema,
  rescheduleSchema,
  statusChangeSchema,
  type ManualBookingInput,
  type RescheduleInput,
} from "./schemas";

/*
 * Acciones del panel. Cada una:
 *  1) verifica la sesión y la barbería del usuario en el servidor,
 *  2) valida la entrada con zod,
 *  3) llama a una función de la base de datos que vuelve a comprobar
 *     pertenencia, disponibilidad (con bloqueo + restricción EXCLUDE) y reglas.
 */

function refresh() {
  revalidatePath("/admin", "layout");
}

export type CreatedManualBooking = { id: string; code: string; privateLink: string };

/**
 * Reserva manual (teléfono, presencial). Devuelve el enlace privado UNA sola vez
 * para que el barbero se lo envíe al cliente; no se guarda en ningún lado.
 */
export async function createManualBookingAction(input: ManualBookingInput): Promise<AdminResult<CreatedManualBooking>> {
  const ctx = await requireAdminContext();
  const parsed = manualBookingSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_create_booking", {
    p_barbershop_id: ctx.shop.id,
    p_service_id: d.serviceId,
    p_starts_at: zonedToUtcIso(d.date, d.time, ctx.shop.timezone),
    p_customer_name: d.fullName,
    p_customer_phone: normalizePhone(d.phone)!,
    p_customer_email: d.email || undefined,
    p_internal_notes: d.internalNotes || undefined,
    p_allow_outside_hours: d.allowOutsideHours,
  });
  if (error) return adminError(error);

  const booking = data as { id: string; code: string; cancel_token: string };
  refresh();
  return {
    ok: true,
    data: {
      id: booking.id,
      code: booking.code,
      privateLink: appointmentUrl(publicEnv().NEXT_PUBLIC_SITE_URL, ctx.shop.slug, booking.cancel_token),
    },
  };
}

export async function rescheduleBookingAction(input: RescheduleInput): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  const parsed = rescheduleSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  const d = parsed.data;

  const startsAt = zonedToUtcIso(d.date, d.time, ctx.shop.timezone);

  const supabase = await createClient();
  if (Date.parse(startsAt) < Date.now()) {
    // Conservar la hora de una cita ya empezada vale (p. ej. para cambiar el servicio).
    const { data: current, error } = await supabase
      .from("bookings")
      .select("starts_at")
      .eq("id", d.bookingId)
      .eq("barbershop_id", ctx.shop.id)
      .maybeSingle();
    if (error) return adminError(error);
    if (!current || Date.parse(current.starts_at) !== Date.parse(startsAt)) {
      return adminError({ message: current ? "starts_in_past" : "booking_not_found" });
    }
  }
  const { error } = await supabase.rpc("admin_reschedule_booking", {
    p_booking_id: d.bookingId,
    p_service_id: d.serviceId,
    p_starts_at: startsAt,
    p_allow_outside_hours: d.allowOutsideHours,
  });
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}

export async function changeBookingStatusAction(input: {
  bookingId: string;
  status: "confirmed" | "completed" | "cancelled" | "no_show";
  reason?: string;
}): Promise<AdminResult> {
  await requireAdminContext();
  const parsed = statusChangeSchema.safeParse(input);
  if (!parsed.success) return invalid();

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_booking_status", {
    p_booking_id: parsed.data.bookingId,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason || undefined,
  });
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}

export async function updateInternalNotesAction(input: { bookingId: string; notes: string }): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  const parsed = notesSchema.safeParse(input);
  if (!parsed.success) return invalid("Las notas son demasiado largas.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .update({ internal_notes: parsed.data.notes || null })
    .eq("id", parsed.data.bookingId)
    .eq("barbershop_id", ctx.shop.id)
    .select("id");
  if (error) return adminError(error);
  if (!data?.length) return invalid("No se encontró la reserva.");
  refresh();
  return { ok: true, data: undefined };
}

/** Genera un enlace privado nuevo (el anterior deja de funcionar). */
export async function regenerateLinkAction(input: { bookingId: string }): Promise<AdminResult<{ privateLink: string }>> {
  const ctx = await requireAdminContext();
  if (!/^[0-9a-f-]{36}$/i.test(input.bookingId)) return invalid();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_regenerate_booking_link", { p_booking_id: input.bookingId });
  if (error) return adminError(error);
  return {
    ok: true,
    data: { privateLink: appointmentUrl(publicEnv().NEXT_PUBLIC_SITE_URL, ctx.shop.slug, data) },
  };
}

/** Horarios libres para un servicio y fecha (misma función que usa la página pública). */
export async function getFreeSlotsAction(input: {
  serviceId: string;
  date: string;
}): Promise<AdminResult<string[]>> {
  const ctx = await requireAdminContext();
  if (!/^[0-9a-f-]{36}$/i.test(input.serviceId) || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return invalid();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_available_slots", {
    p_slug: ctx.shop.slug,
    p_service_id: input.serviceId,
    p_date: input.date,
  });
  if (error) return adminError(error);
  return { ok: true, data: (data ?? []).map((s) => s.starts_at) };
}
