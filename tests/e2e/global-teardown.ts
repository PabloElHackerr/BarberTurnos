import { SLUG, STAFF, sql } from "./helpers";

export default function globalTeardown() {
  sql(`update barbershops set max_bookings_per_ip_hour = default where slug = '${SLUG}'`);
  sql(`delete from auth.users where email = '${STAFF.email}'`);
}
