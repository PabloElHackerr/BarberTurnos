"use server";

import { revalidatePath } from "next/cache";

import { requireAdminContext } from "@/features/auth/session";
import { adminError, type AdminResult } from "@/features/admin/result";
import { createClient } from "@/lib/supabase/server";

export async function markAllNotificationsReadAction(): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("barbershop_id", ctx.shop.id)
    .is("read_at", null);
  if (error) return adminError(error);
  revalidatePath("/admin", "layout");
  return { ok: true, data: undefined };
}
