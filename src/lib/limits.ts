import { z } from "zod";

/**
 * Límites de los formularios. Son los mismos que impone la base de datos
 * (tests/integration/limits.test.ts falla si se separan).
 */
export const LIMITS = {
  personName: { min: 2, max: 120 },
  shopName: { min: 2, max: 120 },
  serviceName: { min: 2, max: 80 },
  serviceDescription: 300,
  servicePrice: 100_000_000,
  serviceMinutes: { min: 5, max: 480 },
  shopDescription: 500,
  address: 200,
  city: 80,
  url: 200,
  email: 254,
  customerNotes: 2000,
  internalNotes: 2000,
  cancelReason: 500,
  scheduleReason: 200,
  blockDays: 366,
} as const;

/** Longitud como la cuenta PostgreSQL: un emoji es un carácter, no dos. */
export const charLength = (text: string) => [...text].length;

export const textUpTo = (max: number, message = `Máximo ${max} caracteres`) =>
  z
    .string()
    .trim()
    .refine((v) => charLength(v) <= max, message);

export const nameBetween = ({ min, max }: { min: number; max: number }, tooShort: string) =>
  textUpTo(max).refine((v) => charLength(v) >= min, tooShort);

export const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || (v.length <= LIMITS.email && z.email().safeParse(v).success), "Correo no válido");
