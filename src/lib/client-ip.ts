import "server-only";

import { headers } from "next/headers";

/**
 * IP del visitante. Solo se confía en la cabecera que escribe Vercel: cualquier
 * otra (x-forwarded-for…) la puede inventar el cliente. Fuera de Vercel (local y
 * CI) todos comparten el mismo valor.
 */
export async function getClientIp(): Promise<string> {
  if (!process.env.VERCEL) return "local";
  return (await headers()).get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "desconocida";
}
