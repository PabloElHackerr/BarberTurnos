import { z } from "zod";

/**
 * Variables públicas (disponibles en navegador y servidor).
 * Se referencian de forma explícita para que Next.js pueda inyectarlas en el bundle.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ message: "NEXT_PUBLIC_SUPABASE_URL debe ser una URL válida" }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(20, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY falta o es inválida"),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(10, "NEXT_PUBLIC_TURNSTILE_SITE_KEY falta"),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
});

function loadPublicEnv() {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
  });

  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(
      `Configuración inválida de variables de entorno:\n${issues}\n` +
        "Revisa tu archivo .env.local (usa .env.example como plantilla).",
    );
  }
  return parsed.data;
}

let cached: z.infer<typeof publicEnvSchema> | undefined;

/** Devuelve las variables públicas validadas. Falla con un mensaje claro si faltan. */
export function publicEnv() {
  cached ??= loadPublicEnv();
  return cached;
}
