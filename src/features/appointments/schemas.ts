import { z } from "zod";

import { LIMITS, nameBetween, optionalEmail, textUpTo } from "@/lib/limits";
import { normalizePhone } from "@/lib/phone";

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige una fecha");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Elige una hora");

export const manualBookingSchema = z.object({
  serviceId: z.uuid("Elige un servicio"),
  date: ymd,
  time: hhmm,
  fullName: nameBetween(LIMITS.personName, "Escribe el nombre del cliente"),
  phone: z
    .string()
    .trim()
    .refine((v) => normalizePhone(v) !== null, "Escribe un celular válido"),
  email: optionalEmail.default(""),
  internalNotes: textUpTo(LIMITS.internalNotes).default(""),
  allowOutsideHours: z.boolean().default(false),
});
export type ManualBookingInput = z.input<typeof manualBookingSchema>;

export const rescheduleSchema = z.object({
  bookingId: z.uuid(),
  serviceId: z.uuid(),
  date: ymd,
  time: hhmm,
  allowOutsideHours: z.boolean().default(false),
});
export type RescheduleInput = z.input<typeof rescheduleSchema>;

export const statusChangeSchema = z.object({
  bookingId: z.uuid(),
  status: z.enum(["confirmed", "completed", "cancelled", "no_show"]),
  reason: textUpTo(LIMITS.cancelReason).optional(),
});

export const notesSchema = z.object({
  bookingId: z.uuid(),
  notes: textUpTo(LIMITS.internalNotes),
});

export const bookingFiltersSchema = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  estado: z.enum(["active", "unclosed", "all", "pending", "confirmed", "completed", "cancelled", "no_show"]).optional().catch(undefined),
  desde: ymd.optional().catch(undefined),
  hasta: ymd.optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(1000).optional().catch(undefined),
  reserva: z.uuid().optional().catch(undefined),
  nueva: z.literal("1").optional().catch(undefined),
});
