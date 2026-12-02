import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";

/**
 * Conversión entre "hora de pared" de la barbería (fecha + hora local) e
 * instantes UTC. Toda la lógica de fechas del panel pasa por aquí.
 */

/** "2026-12-04" + "10:30" en America/Bogota → ISO UTC. */
export function zonedToUtcIso(ymd: string, hhmm: string, timeZone: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const [h, min] = hhmm.split(":").map(Number);
  return new Date(new TZDate(y, m - 1, d, h, min, 0, timeZone).getTime()).toISOString();
}

/** ISO UTC → { ymd, hhmm } en la zona horaria de la barbería. */
export function utcToZoned(iso: string, timeZone: string): { ymd: string; hhmm: string } {
  const z = new TZDate(new Date(iso).getTime(), timeZone);
  return { ymd: format(z, "yyyy-MM-dd"), hhmm: format(z, "HH:mm") };
}

/** Hoy (YYYY-MM-DD) en la zona horaria dada. */
export function todayYmd(timeZone: string): string {
  return format(new TZDate(Date.now(), timeZone), "yyyy-MM-dd");
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return format(addDays(new Date(y, m - 1, d), days), "yyyy-MM-dd");
}

/** Rango UTC [inicio, fin) de uno o varios días locales. */
export function zonedDayRange(fromYmd: string, toYmdExclusive: string, timeZone: string) {
  return { from: zonedToUtcIso(fromYmd, "00:00", timeZone), to: zonedToUtcIso(toYmdExclusive, "00:00", timeZone) };
}
