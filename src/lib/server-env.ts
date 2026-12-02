import "server-only";

import { z } from "zod";

/** Secretos: solo servidor. Nunca llevan el prefijo NEXT_PUBLIC_ ni se registran. */
const serverEnvSchema = z.object({
  BOOKING_TICKET_SECRET: z.string().regex(/^[0-9a-f]{64}$/),
});

let cached: z.infer<typeof serverEnvSchema> | undefined;

export function serverEnv() {
  if (cached) return cached;
  const parsed = serverEnvSchema.safeParse({ BOOKING_TICKET_SECRET: process.env.BOOKING_TICKET_SECRET });
  if (!parsed.success) {
    // Solo los nombres de las variables: nunca sus valores.
    const names = [...new Set(parsed.error.issues.map((i) => i.path.join(".")))].join(", ");
    throw new Error(`Faltan secretos del servidor o no son válidos: ${names}. Revisa .env.example.`);
  }
  cached = parsed.data;
  return cached;
}
