import "server-only";

import type { AdminContext } from "@/features/auth/session";
import type { BookingStatus } from "@/features/admin/status";
import { createClient } from "@/lib/supabase/server";

export const CUSTOMERS_PAGE_SIZE = 30;

export type CustomerRow = {
  id: string;
  full_name: string;
  phone_e164: string;
  email: string | null;
  notes: string | null;
  created_at: string;
  total_bookings: number;
  completed_bookings: number;
  cancelled_bookings: number;
  no_show_bookings: number;
  last_visit_at: string | null;
  next_booking_at: string | null;
  total_spent: number;
};

export type CustomerSort = "recientes" | "visitas" | "nombre";

/** Clientes de la barbería (vista con RLS del usuario: solo su barbería). */
export async function listCustomers(ctx: AdminContext, opts: { q?: string; page?: number; sort?: CustomerSort }) {
  const supabase = await createClient();
  const page = Math.max(1, opts.page ?? 1);
  let query = supabase
    .from("customer_overview")
    .select("*", { count: "exact" })
    .eq("barbershop_id", ctx.shop.id);

  if (opts.q?.trim()) {
    const term = opts.q.trim().replace(/[%_,()]/g, " ");
    const digits = term.replace(/\D/g, "");
    query = digits.length >= 4
      ? query.or(`full_name.ilike.%${term}%,phone_e164.ilike.%${digits}%`)
      : query.ilike("full_name", `%${term}%`);
  }

  if (opts.sort === "nombre") query = query.order("full_name");
  else if (opts.sort === "visitas") query = query.order("completed_bookings", { ascending: false }).order("full_name");
  else query = query.order("created_at", { ascending: false });

  const { data, error, count } = await query.range((page - 1) * CUSTOMERS_PAGE_SIZE, page * CUSTOMERS_PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  return { items: (data ?? []) as CustomerRow[], total: count ?? 0, page };
}

export type CustomerBooking = {
  id: string;
  code: string;
  status: BookingStatus;
  starts_at: string;
  service_name: string;
  price: number;
};

export type CustomerConsent = { notice_version: string; accepted_at: string };

export async function getCustomer(ctx: AdminContext, id: string) {
  const supabase = await createClient();
  const [{ data: customer, error }, { data: bookings }, { data: consent }] = await Promise.all([
    supabase.from("customer_overview").select("*").eq("barbershop_id", ctx.shop.id).eq("id", id).maybeSingle(),
    supabase
      .from("bookings")
      .select("id, code, status, starts_at, service_name, price")
      .eq("barbershop_id", ctx.shop.id)
      .eq("customer_id", id)
      .order("starts_at", { ascending: false })
      .limit(100),
    supabase
      .from("customer_consents")
      .select("notice_version, accepted_at")
      .eq("barbershop_id", ctx.shop.id)
      .eq("customer_id", id)
      .order("accepted_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  if (!customer) return null;
  return { customer: customer as CustomerRow, bookings: (bookings ?? []) as CustomerBooking[], consent };
}
