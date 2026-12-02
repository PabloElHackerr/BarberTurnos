import "server-only";

import type { AdminContext } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

export type PanelNotification = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
  booking_id: string | null;
};

export async function getRecentNotifications(ctx: AdminContext) {
  const supabase = await createClient();
  const [{ data, error }, { count }] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, title, body, read_at, created_at, booking_id")
      .eq("barbershop_id", ctx.shop.id)
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("barbershop_id", ctx.shop.id)
      .is("read_at", null),
  ]);
  if (error) throw new Error(error.message);
  return { items: (data ?? []) as PanelNotification[], unread: count ?? 0 };
}
