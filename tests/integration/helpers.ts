import { randomUUID } from "node:crypto";

import { signBookingTicket } from "@/features/booking/ticket";

/** Versión vigente del texto de autorización (migración 008). */
export const CONSENT_VERSION = "2026-12-02";

export const SLUG = "barberia-el-estilo";

/** Ticket válido, como el que emite el servidor. Cada uno simula una IP distinta salvo que se indique. */
export function testTicket(overrides: Partial<Parameters<typeof signBookingTicket>[1]> = {}) {
  const secret = process.env.BOOKING_TICKET_SECRET;
  if (!secret) throw new Error("Falta BOOKING_TICKET_SECRET: ejecuta npm run db:secrets");
  return signBookingTicket(secret, { slug: SLUG, ip: `prueba-${randomUUID()}`, ...overrides });
}
