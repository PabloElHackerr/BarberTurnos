import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { es } from "date-fns/locale";

import { siteConfig } from "@/config/site";

/** $ 25.000 (los pesos colombianos se muestran sin decimales). */
export function formatCurrency(
  amount: number,
  currency: string = siteConfig.defaults.currency,
  locale: string = siteConfig.defaults.locale,
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "COP" ? 0 : 2,
  }).format(amount);
}

/** 45 min · 1 h · 1 h 30 min */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/**
 * Formatea un instante (UTC/ISO) en la zona horaria de la barbería.
 * Nunca usar la zona del navegador ni la del servidor para mostrar citas.
 */
export function formatInTimeZone(
  instant: string | Date,
  pattern: string,
  timeZone: string = siteConfig.defaults.timezone,
): string {
  const date = new TZDate(new Date(instant), timeZone);
  return format(date, pattern, { locale: es });
}

/** "martes, 2 de diciembre" */
export function formatLongDate(instant: string | Date, timeZone?: string): string {
  return formatInTimeZone(instant, "EEEE, d 'de' MMMM", timeZone);
}

/** "3:30 p. m." (formato colombiano, en la zona horaria de la barbería). */
export function formatTime(
  instant: string | Date,
  timeZone: string = siteConfig.defaults.timezone,
  locale: string = siteConfig.defaults.locale,
): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  })
    .format(new Date(instant))
    .replace(/\u00a0|\u202f/g, " ");
}
