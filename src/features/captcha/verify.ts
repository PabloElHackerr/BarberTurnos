/**
 * Validación de Turnstile en el servidor. Falla cerrado: si Cloudflare no responde
 * o la configuración es incorrecta, NO se deja pasar.
 */
import { randomUUID } from "node:crypto";

import { z } from "zod";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 4_000;

/** Token que generan las claves de prueba oficiales. Las claves reales lo rechazan. */
export const TURNSTILE_DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

/** Claves de prueba oficiales y públicas de Cloudflare: 1x000…AA, 2x000…AA, 3x000…AA. */
export function isTurnstileTestSecret(secret: string) {
  return /^[123]x0+AA$/.test(secret);
}

const responseSchema = z.object({
  success: z.boolean(),
  action: z.string().optional(),
  "error-codes": z.array(z.string()).optional().default([]),
});

export type CaptchaResult = "ok" | "failed" | "unavailable";

/** Errores que no son culpa del visitante. */
const serviceErrors = new Set(["internal-error", "missing-input-secret", "invalid-input-secret", "bad-request"]);

async function siteverify(payload: string, fetcher: typeof fetch) {
  try {
    const response = await fetcher(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    return responseSchema.parse(await response.json());
  } catch (error) {
    // Solo el tipo de error: nunca el contenido de la petición.
    console.error("Turnstile: siteverify no respondió:", error instanceof Error ? error.name : "desconocido");
    return null;
  }
}

export async function verifyTurnstile(
  params: { secret: string; token: string; action: string; ip?: string },
  fetcher: typeof fetch = fetch,
): Promise<CaptchaResult> {
  if (!params.token || params.token.length > 2048) return "failed";

  // Un solo reintento ante un corte pasajero. La misma clave evita que Cloudflare
  // tome el segundo intento por un token repetido.
  const payload = JSON.stringify({
    secret: params.secret,
    response: params.token,
    remoteip: params.ip,
    idempotency_key: randomUUID(),
  });
  const body = (await siteverify(payload, fetcher)) ?? (await siteverify(payload, fetcher));
  if (!body) return "unavailable";

  if (!body.success) {
    const codes = body["error-codes"];
    if (!codes.some((c) => serviceErrors.has(c))) return "failed";
    console.error("Turnstile: error de servicio o configuración:", codes.join(", "));
    return "unavailable";
  }
  // Un token resuelto en otro formulario no sirve aquí. Las claves de prueba no devuelven la acción.
  if (!isTurnstileTestSecret(params.secret) && body.action !== params.action) return "failed";
  return "ok";
}
