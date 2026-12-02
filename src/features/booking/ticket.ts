/**
 * Ticket firmado que autoriza UNA reserva pública. Lo verifica y consume la base
 * de datos (migración 006). Solo para el servidor: usa el secreto compartido con
 * Supabase Vault. Las funciones reciben el secreto para poder probarse.
 */
import { createHmac, randomBytes } from "node:crypto";

function hmac(secret: string, value: string) {
  return createHmac("sha256", secret).update(value).digest("hex");
}

/** IPv6 se agrupa por /64: un mismo equipo puede cambiar libremente dentro de ese bloque. */
export function ipBucket(ip: string): string {
  const value = ip.trim().toLowerCase();
  if (!value.includes(":")) return value;
  const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1];
  const [head, tail] = value.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups =
    tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":");
}

/** Identificador de la IP con clave: la IP no se puede recuperar sin el secreto. */
export function hashIp(secret: string, ip: string): string {
  return hmac(secret, `ip:${ipBucket(ip)}`);
}

export function signBookingTicket(secret: string, params: { slug: string; ip: string; issuedAt?: Date }): string {
  const issuedAt = Math.floor((params.issuedAt ?? new Date()).getTime() / 1000);
  const payload = ["v1", params.slug, issuedAt, randomBytes(16).toString("hex"), hashIp(secret, params.ip)].join(".");
  return `${payload}.${hmac(secret, payload)}`;
}
