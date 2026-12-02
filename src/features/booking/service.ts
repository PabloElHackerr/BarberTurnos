/**
 * Acceso a la API pública de reservas en Supabase.
 * Recibe el cliente por parámetro para poder probarse contra la base local.
 * Toda validación de negocio definitiva ocurre en la base de datos (RPC).
 */
import type { PublicClient } from "@/lib/supabase/public";
import { normalizePhone } from "@/lib/phone";

import { bookingError, toBookingErrorCode } from "./errors";
import { createBookingSchema, ymdSchema, type CreateBookingInput } from "./schemas";
import type {
  ActionResult,
  AvailableSlot,
  BookingDetails,
  BookingSummary,
  CreatedBooking,
  PublicBarbershop,
} from "./types";

export async function fetchPublicBarbershop(client: PublicClient, slug: string) {
  const { data, error } = await client.rpc("get_public_barbershop", { p_slug: slug });
  if (error) throw new Error(`No se pudo cargar la barbería: ${error.message}`);
  return (data as PublicBarbershop | null) ?? null;
}

export async function fetchAvailableDates(
  client: PublicClient,
  params: { slug: string; serviceId: string; from: string; to: string },
): Promise<ActionResult<string[]>> {
  if (!ymdSchema.safeParse(params.from).success || !ymdSchema.safeParse(params.to).success) {
    return bookingError("validation_error");
  }
  const { data, error } = await client.rpc("get_available_dates", {
    p_slug: params.slug,
    p_service_id: params.serviceId,
    p_from: params.from,
    p_to: params.to,
  });
  if (error) return bookingError(toBookingErrorCode(error));
  return { ok: true, data: data ?? [] };
}

export async function fetchAvailableSlots(
  client: PublicClient,
  params: { slug: string; serviceId: string; date: string },
): Promise<ActionResult<AvailableSlot[]>> {
  if (!ymdSchema.safeParse(params.date).success) return bookingError("validation_error");
  const { data, error } = await client.rpc("get_available_slots", {
    p_slug: params.slug,
    p_service_id: params.serviceId,
    p_date: params.date,
  });
  if (error) return bookingError(toBookingErrorCode(error));
  return {
    ok: true,
    data: (data ?? []).map((s) => ({
      startsAt: new Date(s.starts_at).toISOString(),
      endsAt: new Date(s.ends_at).toISOString(),
    })),
  };
}

export async function createBooking(
  client: PublicClient,
  input: CreateBookingInput,
  ticket: string,
): Promise<ActionResult<CreatedBooking>> {
  const parsed = createBookingSchema.safeParse(input);
  if (!parsed.success) return bookingError("validation_error");

  const { slug, serviceId, startsAt, customer, consentVersion } = parsed.data;
  const phone = normalizePhone(customer.phone);
  if (!phone) return bookingError("invalid_phone");

  const { data, error } = await client.rpc("create_booking_with_ticket", {
    p_ticket: ticket,
    p_consent_version: consentVersion,
    p_slug: slug,
    p_service_id: serviceId,
    p_starts_at: new Date(startsAt).toISOString(),
    p_customer_name: customer.fullName,
    p_customer_phone: phone,
    p_customer_email: customer.email || undefined,
  });
  if (error) return bookingError(toBookingErrorCode(error));
  return { ok: true, data: data as CreatedBooking };
}

export async function fetchBookingByToken(client: PublicClient, token: string) {
  const { data, error } = await client.rpc("get_booking_by_token", { p_token: token });
  if (error) throw new Error(`No se pudo consultar la reserva: ${error.message}`);
  return (data as BookingDetails | null) ?? null;
}

export async function cancelBookingByToken(
  client: PublicClient,
  token: string,
  reason?: string,
): Promise<ActionResult<BookingSummary>> {
  const { data, error } = await client.rpc("cancel_booking_by_token", {
    p_token: token,
    p_reason: reason?.trim() ? reason.trim().slice(0, 500) : undefined,
  });
  if (error) return bookingError(toBookingErrorCode(error));
  return { ok: true, data: data as BookingSummary };
}
