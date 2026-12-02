import { execFileSync } from "node:child_process";

import { expect, it } from "vitest";

import { LIMITS } from "@/lib/limits";

/** Definiciones reales de las restricciones en la base local. */
const rows = execFileSync(
  "docker",
  ["exec", "supabase_db_barber", "psql", "-U", "postgres", "-AtF", "\t", "-c",
    "select conname, pg_get_constraintdef(oid) from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace"],
  { encoding: "utf8" },
);
const constraints = new Map(rows.trim().split("\n").map((row) => row.split("\t") as [string, string]));

const range = ({ min, max }: { min: number; max: number }) => [`>= ${min})`, `<= ${max})`];
const upTo = (max: number) => [`<= ${max})`];

it.each([
  ["customers_name_length", range(LIMITS.personName)],
  ["barbershops_name_length", range(LIMITS.shopName)],
  ["services_name_length", range(LIMITS.serviceName)],
  ["services_description_length", upTo(LIMITS.serviceDescription)],
  ["services_price_range", [String(LIMITS.servicePrice)]],
  ["services_duration_range", range(LIMITS.serviceMinutes)],
  ["barbershops_description_length", upTo(LIMITS.shopDescription)],
  ["barbershops_address_length", upTo(LIMITS.address)],
  ["barbershops_city_length", upTo(LIMITS.city)],
  ["barbershops_email_length", upTo(LIMITS.email)],
  ["barbershops_instagram_url", upTo(LIMITS.url)],
  ["customers_email_length", upTo(LIMITS.email)],
  ["customers_notes_length", upTo(LIMITS.customerNotes)],
  ["bookings_notes_length", upTo(LIMITS.internalNotes)],
  ["bookings_cancel_reason_length", upTo(LIMITS.cancelReason)],
  ["schedule_overrides_reason_length", upTo(LIMITS.scheduleReason)],
  ["time_blocks_reason_length", upTo(LIMITS.scheduleReason)],
  ["time_blocks_max_length", [`${LIMITS.blockDays} days`]],
])("el formulario y la base comparten el límite: %s", (name, expected) => {
  const definition = constraints.get(name);
  expect(definition, name).toBeDefined();
  for (const part of expected) expect(definition).toContain(part);
});
