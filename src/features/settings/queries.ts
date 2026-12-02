import "server-only";

import type { AdminContext } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function getShopSettings(ctx: AdminContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("barbershops")
    .select(
      "name, slug, description, address, city, phone, whatsapp_phone, email, instagram_url, slot_interval_min, min_notice_min, max_days_ahead, buffer_min, auto_confirm, max_active_bookings_per_phone, max_bookings_per_ip_hour, allow_customer_cancellation, cancellation_min_notice_min",
    )
    .eq("id", ctx.shop.id)
    .single();
  if (error) throw new Error(error.message);
  return data;
}
export type ShopSettings = Awaited<ReturnType<typeof getShopSettings>>;
