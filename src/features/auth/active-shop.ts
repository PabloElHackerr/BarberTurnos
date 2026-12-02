/** Barbería elegida por quien pertenece a varias. Se firma y se ata al usuario. */
import { createHmac, timingSafeEqual } from "node:crypto";

export const ACTIVE_SHOP_COOKIE = "barberia_activa";

function signature(secret: string, userId: string, shopId: string) {
  return createHmac("sha256", secret).update(`shop:${userId}:${shopId}`).digest("hex");
}

export function signActiveShop(secret: string, userId: string, shopId: string) {
  return `${shopId}.${signature(secret, userId, shopId)}`;
}

/**
 * Devuelve la barbería de la cookie si la firma es válida. NO concede acceso: en cada
 * petición se comprueba además que el usuario siga siendo miembro.
 */
export function readActiveShop(secret: string, userId: string, cookie: string | undefined): string | null {
  const match = cookie?.match(/^([0-9a-f-]{36})\.([0-9a-f]{64})$/);
  if (!match) return null;
  const expected = signature(secret, userId, match[1]);
  return timingSafeEqual(Buffer.from(match[2]), Buffer.from(expected)) ? match[1] : null;
}
