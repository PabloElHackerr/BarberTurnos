import { z } from "zod";

import { LIMITS, nameBetween, optionalEmail, textUpTo } from "@/lib/limits";
import { normalizePhone } from "@/lib/phone";

const optionalText = (max: number) => textUpTo(max).default("");
const optionalPhone = z
  .string()
  .trim()
  .default("")
  .refine((v) => v === "" || normalizePhone(v) !== null, "Número no válido");

export const shopProfileSchema = z.object({
  name: nameBetween(LIMITS.shopName, "El nombre es muy corto"),
  description: optionalText(LIMITS.shopDescription),
  address: optionalText(LIMITS.address),
  city: optionalText(LIMITS.city),
  phone: optionalPhone,
  whatsappPhone: optionalPhone,
  email: optionalEmail.default(""),
  instagramUrl: z
    .string()
    .trim()
    .max(LIMITS.url)
    .default("")
    .refine((v) => v === "" || /^https:\/\/(www\.)?instagram\.com\/[\w.]+\/?$/.test(v), "Usa un enlace como https://instagram.com/tu_barberia"),
});
export type ShopProfileInput = z.input<typeof shopProfileSchema>;

export const bookingPolicySchema = z.object({
  slotIntervalMin: z.coerce.number().refine((v) => [5, 10, 15, 20, 30, 60].includes(v), "Intervalo no válido"),
  minNoticeMin: z.coerce.number().int().min(0).max(10080),
  maxDaysAhead: z.coerce.number().int().min(1, "Mínimo 1 día").max(365, "Máximo 365 días"),
  bufferMin: z.coerce.number().int().min(0).max(120, "Máximo 120 minutos"),
  maxActiveBookingsPerPhone: z.coerce.number().int().min(1).max(50),
  maxBookingsPerIpHour: z.coerce.number().int().min(1, "Mínimo 1 reserva por hora").max(1000),
  autoConfirm: z.boolean(),
  allowCustomerCancellation: z.boolean(),
  cancellationMinNoticeMin: z.coerce.number().int().min(0).max(10080),
});
export type BookingPolicyInput = z.input<typeof bookingPolicySchema>;
