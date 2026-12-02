import "server-only";

import type { AdminContext } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

export type AdminService = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  duration_min: number;
  is_active: boolean;
};

export async function listServices(ctx: AdminContext): Promise<AdminService[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .select("id, name, description, price, duration_min, is_active")
    .eq("barbershop_id", ctx.shop.id)
    .is("archived_at", null)
    .order("sort_order")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data ?? [];
}
