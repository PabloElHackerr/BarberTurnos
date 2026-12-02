"use server";

/**
 * Server Actions del flujo público. Son endpoints públicos: validan la entrada
 * y delegan en funciones de la base de datos que vuelven a validar todo.
 */
import { getClientIp } from "@/lib/client-ip";
import { serverEnv } from "@/lib/server-env";
import { createPublicClient } from "@/lib/supabase/public";

import { bookingError } from "./errors";
import { availabilityQuerySchema, cancelTokenSchema, createBookingSchema, ymdSchema } from "./schemas";
import * as service from "./service";
import type { CreateBookingInput } from "./schemas";
import { signBookingTicket } from "./ticket";

export async function getAvailableDatesAction(input: {
  slug: string;
  serviceId: string;
  from: string;
  to: string;
}) {
  const parsed = availabilityQuerySchema.safeParse(input);
  if (!parsed.success || !ymdSchema.safeParse(input.from).success || !ymdSchema.safeParse(input.to).success) {
    return bookingError("validation_error");
  }
  return service.fetchAvailableDates(createPublicClient(), { ...parsed.data, from: input.from, to: input.to });
}

export async function getAvailableSlotsAction(input: { slug: string; serviceId: string; date: string }) {
  const parsed = availabilityQuerySchema.safeParse(input);
  if (!parsed.success) return bookingError("validation_error");
  return service.fetchAvailableSlots(createPublicClient(), { ...parsed.data, date: input.date });
}

export async function createBookingAction(input: CreateBookingInput) {
  const parsed = createBookingSchema.safeParse(input);
  if (!parsed.success) return bookingError("validation_error");
  const ticket = signBookingTicket(serverEnv().BOOKING_TICKET_SECRET, {
    slug: parsed.data.slug,
    ip: await getClientIp(),
  });
  return service.createBooking(createPublicClient(), input, ticket);
}

export async function cancelBookingAction(input: { token: string; reason?: string }) {
  if (!cancelTokenSchema.safeParse(input.token).success) return bookingError("booking_not_found");
  return service.cancelBookingByToken(createPublicClient(), input.token, input.reason);
}

/** Consulta "Mi cita". El token llega en el cuerpo de la petición, nunca en la URL. */
export async function getBookingByTokenAction(input: { token: string }) {
  if (!cancelTokenSchema.safeParse(input.token).success) return null;
  return service.fetchBookingByToken(createPublicClient(), input.token);
}
