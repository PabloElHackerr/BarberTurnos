"use server";

/**
 * Server Actions del flujo público. Son endpoints públicos: validan la entrada
 * y delegan en funciones de la base de datos que vuelven a validar todo.
 */
import { isIP } from "node:net";

import { TURNSTILE_DUMMY_TOKEN, verifyTurnstile } from "@/features/captcha/verify";
import { getClientIp } from "@/lib/client-ip";
import { serverEnv } from "@/lib/server-env";
import { createPublicClient } from "@/lib/supabase/public";

import { BOOKING_CAPTCHA_ACTION } from "./captcha-action";
import { bookingError } from "./errors";
import { availabilityQuerySchema, cancelTokenSchema, slugSchema, ymdSchema } from "./schemas";
import * as service from "./service";
import type { CreateBookingInput } from "./schemas";
import { signBookingTicket } from "./ticket";
import type { ActionResult } from "./types";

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

/** Valida Turnstile y entrega un ticket firmado: autoriza UNA reserva durante 10 minutos. */
export async function requestBookingTicketAction(input: {
  slug: string;
  captchaToken: string;
}): Promise<ActionResult<{ ticket: string }>> {
  const slug = slugSchema.safeParse(input.slug);
  if (!slug.success || typeof input.captchaToken !== "string") return bookingError("validation_error");

  const env = serverEnv();
  const ip = await getClientIp();
  const result = await verifyTurnstile({
    secret: env.TURNSTILE_SECRET_KEY,
    token: input.captchaToken,
    action: BOOKING_CAPTCHA_ACTION,
    ip: isIP(ip) ? ip : undefined,
  });
  if (result !== "ok") return bookingError(result === "failed" ? "captcha_failed" : "captcha_unavailable");

  const ticket = signBookingTicket(env.BOOKING_TICKET_SECRET, {
    slug: slug.data,
    ip,
    // El token de las claves de prueba es siempre el mismo: con él, el id debe ser aleatorio.
    captchaToken: input.captchaToken === TURNSTILE_DUMMY_TOKEN ? undefined : input.captchaToken,
  });
  return { ok: true, data: { ticket } };
}

export async function createBookingAction(input: CreateBookingInput, ticket: string) {
  if (typeof ticket !== "string") return bookingError("ticket_invalid");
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
