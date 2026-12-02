"use server";

import { revalidatePath } from "next/cache";

import { adminError, invalid, type AdminResult } from "@/features/admin/result";
import { canManage, requireAdminContext } from "@/features/auth/session";
import { normalizePhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";

import { bookingPolicySchema, shopProfileSchema, type BookingPolicyInput, type ShopProfileInput } from "./schemas";

const forbidden = () => invalid("Solo el dueño o un administrador puede cambiar la configuración.");

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/reservar/[slug]", "page");
}

export async function saveShopProfileAction(input: ShopProfileInput): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  const parsed = shopProfileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  const s = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("barbershops")
    .update({
      name: s.name,
      description: s.description || null,
      address: s.address || null,
      city: s.city || null,
      phone: s.phone ? normalizePhone(s.phone) : null,
      whatsapp_phone: s.whatsappPhone ? normalizePhone(s.whatsappPhone) : null,
      email: s.email || null,
      instagram_url: s.instagramUrl || null,
    })
    .eq("id", ctx.shop.id);
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}

export async function saveBookingPolicyAction(input: BookingPolicyInput): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  const parsed = bookingPolicySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  const p = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("barbershops")
    .update({
      slot_interval_min: p.slotIntervalMin,
      min_notice_min: p.minNoticeMin,
      max_days_ahead: p.maxDaysAhead,
      buffer_min: p.bufferMin,
      max_active_bookings_per_phone: p.maxActiveBookingsPerPhone,
      max_bookings_per_ip_hour: p.maxBookingsPerIpHour,
      auto_confirm: p.autoConfirm,
      allow_customer_cancellation: p.allowCustomerCancellation,
      cancellation_min_notice_min: p.cancellationMinNoticeMin,
    })
    .eq("id", ctx.shop.id);
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}
