import "server-only";

import type { AdminContext } from "@/features/auth/session";
import type { BookingStatus } from "@/features/admin/status";
import { addDaysYmd, zonedToUtcIso } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const PAGE_SIZE = 25;

const bookingColumns = `
  id, code, status, source, starts_at, ends_at, service_id, service_name, price, duration_min,
  staff_id, customer_name, customer_notes, internal_notes, cancel_reason, cancelled_by, created_at,
  customer:customers!inner(id, full_name, phone_e164, email),
  staff:staff(display_name)
` as const;

export type AdminBooking = {
  id: string;
  code: string;
  status: BookingStatus;
  source: "online" | "manual" | "whatsapp";
  starts_at: string;
  ends_at: string;
  service_id: string;
  service_name: string;
  price: number;
  duration_min: number;
  staff_id: string;
  /** Nombre escrito al reservar; puede diferir del actual de la ficha (customer.full_name). */
  customer_name: string;
  customer_notes: string | null;
  internal_notes: string | null;
  cancel_reason: string | null;
  cancelled_by: "customer" | "staff" | "system" | null;
  created_at: string;
  customer: { id: string; full_name: string; phone_e164: string; email: string | null };
  staff: { display_name: string } | null;
};

export type BookingFilters = {
  q?: string;
  status?: BookingStatus | "active" | "unclosed" | "all";
  from?: string; // YYYY-MM-DD (local)
  to?: string; // YYYY-MM-DD inclusive (local)
  page?: number;
};

/** Lista paginada de reservas con búsqueda por cliente y filtros (RLS aplica). */
export async function listBookings(ctx: AdminContext, filters: BookingFilters) {
  const supabase = await createClient();
  const page = Math.max(1, filters.page ?? 1);
  let query = supabase
    .from("bookings")
    .select(`${bookingColumns}, match:customers(id)`, { count: "exact" })
    .eq("barbershop_id", ctx.shop.id);

  if (filters.q?.trim()) {
    const term = filters.q.trim().replace(/[%_,()]/g, " ");
    const digits = term.replace(/\D/g, "");
    // Por el nombre de la reserva, el actual de la ficha o el celular.
    const inCustomer = `full_name.ilike.%${term}%` + (digits.length >= 4 ? `,phone_e164.ilike.%${digits}%` : "");
    query = query.or(inCustomer, { referencedTable: "match" }).or(`customer_name.ilike.%${term}%,match.not.is.null`);
  }
  if (filters.status === "active") query = query.in("status", ["pending", "confirmed"]);
  else if (filters.status === "unclosed") {
    query = query.in("status", ["pending", "confirmed"]).lt("ends_at", new Date().toISOString());
  } else if (filters.status && filters.status !== "all") query = query.eq("status", filters.status);

  if (filters.from) query = query.gte("starts_at", zonedToUtcIso(filters.from, "00:00", ctx.shop.timezone));
  if (filters.to) query = query.lt("starts_at", zonedToUtcIso(addDaysYmd(filters.to, 1), "00:00", ctx.shop.timezone));

  // Próximas primero cuando se ven activas; historial reciente primero en el resto.
  const ascending = filters.status === "active" || filters.status === "unclosed" || Boolean(filters.from);
  const { data, error, count } = await query
    .order("starts_at", { ascending })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (error) throw new Error(error.message);
  return { items: (data ?? []) as unknown as AdminBooking[], total: count ?? 0, page };
}

export async function getBooking(ctx: AdminContext, id: string) {
  const supabase = await createClient();
  const [{ data, error }, { data: events }] = await Promise.all([
    supabase.from("bookings").select(bookingColumns).eq("barbershop_id", ctx.shop.id).eq("id", id).maybeSingle(),
    supabase
      .from("booking_events")
      .select("id, event_type, actor, data, created_at")
      .eq("booking_id", id)
      .order("created_at", { ascending: true }),
  ]);
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { booking: data as unknown as AdminBooking, events: events ?? [] };
}

/** Reservas que se cruzan con un rango (calendario). Excluye canceladas si se indica. */
export async function listBookingsInRange(ctx: AdminContext, fromIso: string, toIso: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(bookingColumns)
    .eq("barbershop_id", ctx.shop.id)
    .lt("starts_at", toIso)
    .gt("ends_at", fromIso)
    .order("starts_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as AdminBooking[];
}

export async function listUpcomingBookings(ctx: AdminContext, limit = 8) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(bookingColumns)
    .eq("barbershop_id", ctx.shop.id)
    .in("status", ["pending", "confirmed"])
    .gte("ends_at", new Date().toISOString())
    .order("starts_at")
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as AdminBooking[];
}

export async function listActiveServices(ctx: AdminContext) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .select("id, name, price, duration_min, is_active")
    .eq("barbershop_id", ctx.shop.id)
    .is("archived_at", null)
    .order("sort_order");
  if (error) throw new Error(error.message);
  return data ?? [];
}
