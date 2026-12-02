import { z } from "zod";

import { LIMITS } from "@/lib/limits";
import { normalizePhone } from "@/lib/phone";

export const ymdSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");
export const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60);

/** Datos personales del cliente. Se usa igual en el formulario y en el servidor. */
export const customerDetailsSchema = z.object({
  fullName: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(LIMITS.personName.min, "Escribe tu nombre completo")
        .max(LIMITS.personName.max, "El nombre es demasiado largo")
        .regex(/^[\p{L}\p{M}' .-]+$/u, "El nombre solo puede tener letras"),
    ),
  phone: z
    .string()
    .trim()
    .min(1, "Escribe tu número de celular o WhatsApp")
    .refine((v) => normalizePhone(v) !== null, "Número no válido. Ej.: 300 123 4567"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(LIMITS.email)
    .refine((v) => v === "" || z.email().safeParse(v).success, "Correo no válido")
    .optional()
    .default(""),
});

/** Formulario público: datos + autorización expresa (casilla desmarcada al inicio). */
export const bookingFormSchema = customerDetailsSchema.extend({
  consent: z.boolean().refine((v) => v, "Para reservar debes autorizar el tratamiento de tus datos"),
});
export type BookingFormInput = z.input<typeof bookingFormSchema>;
export type BookingForm = z.output<typeof bookingFormSchema>;

export type CustomerDetailsInput = z.input<typeof customerDetailsSchema>;
export type CustomerDetails = z.output<typeof customerDetailsSchema>;

export const createBookingSchema = z.object({
  slug: slugSchema,
  serviceId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
  customer: customerDetailsSchema,
  /** Versión del texto de autorización que aceptó el cliente. */
  consentVersion: z.string().min(1).max(20),
});

export type CreateBookingInput = z.input<typeof createBookingSchema>;

export const availabilityQuerySchema = z.object({
  slug: slugSchema,
  serviceId: z.uuid(),
});

/** Token del enlace privado: base64url de 32 bytes (43 caracteres). */
export const cancelTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{40,64}$/);
