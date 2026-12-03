import "server-only";

import { z } from "zod";

import { isTurnstileTestSecret } from "@/features/captcha/verify";

import { allowsTestCaptcha } from "./deployment";

/** Secretos: solo servidor. Nunca llevan el prefijo NEXT_PUBLIC_ ni se registran. */
const serverEnvSchema = z.object({
  BOOKING_TICKET_SECRET: z.string().regex(/^[0-9a-f]{64}$/),
  // Las claves de prueba aprueban a cualquiera: en un sitio publicado se rechazan.
  TURNSTILE_SECRET_KEY: z
    .string()
    .min(10)
    .refine(
      (v) =>
        !isTurnstileTestSecret(v) ||
        allowsTestCaptcha({ siteUrl: process.env.NEXT_PUBLIC_SITE_URL, appEnv: process.env.APP_ENV }),
    ),
});

let cached: z.infer<typeof serverEnvSchema> | undefined;

export function serverEnv() {
  if (cached) return cached;
  const parsed = serverEnvSchema.safeParse({
    BOOKING_TICKET_SECRET: process.env.BOOKING_TICKET_SECRET,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
  });
  if (!parsed.success) {
    // Solo los nombres de las variables: nunca sus valores.
    const names = [...new Set(parsed.error.issues.map((i) => i.path.join(".")))].join(", ");
    throw new Error(`Faltan secretos del servidor o no son válidos: ${names}. Revisa .env.example.`);
  }
  cached = parsed.data;
  return cached;
}
