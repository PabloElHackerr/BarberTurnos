import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

/**
 * Normaliza un teléfono al formato E.164 (+573001234567).
 * Es la clave para no duplicar clientes dentro de una barbería.
 * Devuelve null si el número no es válido.
 */
export function normalizePhone(input: string, defaultCountry: CountryCode = "CO"): string | null {
  const cleaned = input.trim();
  if (!cleaned) return null;
  const phone = parsePhoneNumberFromString(cleaned, defaultCountry);
  if (!phone || !phone.isValid()) return null;
  return phone.number;
}

/** Formato legible para mostrar: +57 300 1234567 */
export function formatPhone(e164: string): string {
  const phone = parsePhoneNumberFromString(e164);
  return phone ? phone.formatInternational() : e164;
}

/** Enlace wa.me para abrir un chat de WhatsApp con el cliente. */
export function whatsappLink(e164: string, message?: string): string {
  const digits = e164.replace(/\D/g, "");
  const query = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits}${query}`;
}
