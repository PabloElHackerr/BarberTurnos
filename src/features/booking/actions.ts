"use server";

/**
 * Server Actions del flujo público. Son endpoints públicos: validan la entrada
 * y delegan en funciones de la base de datos que vuelven a validar todo.
 */
import { createPublicClient } from "@/lib/supabase/public";

import { bookingError } from "./errors";
import { availabilityQuerySchema, cancelTokenSchema, ymdSchema } from "./schemas";
import * as service from "./service";
import type { CreateBookingInput } from "./schemas";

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
  return service.createBooking(createPublicClient(), input);
}

export async function cancelBookingAction(input: { token: string; reason?: string }) {
  if (!cancelTokenSchema.safeParse(input.token).success) return bookingError("booking_not_found");
  return service.cancelBookingByToken(createPublicClient(), input.token, input.reason);
}
