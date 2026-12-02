import { SLUG, sql } from "./helpers";

/** Todas las pruebas salen de la misma conexión: sin esto agotarían el límite por IP. */
export default function globalSetup() {
  sql(`update barbershops set max_bookings_per_ip_hour = 1000 where slug = '${SLUG}'`);
}
