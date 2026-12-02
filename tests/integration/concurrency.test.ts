/**
 * Reservas simultáneas REALES contra Supabase local, a través de la misma API
 * pública que usa la página de reservas (rol anon + RPC).
 *
 * Requiere: npm run db:start && npm run db:reset (carga el seed).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { CONSENT_VERSION, testTicket } from "./helpers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SLUG = "barberia-el-estilo";

type Slot = { starts_at: string; ends_at: string; staff_ids: string[] };
type BookingResult = { code: string; cancel_token: string; starts_at: string };

const createdTokens: string[] = [];

function uniquePhone(i: number) {
  // +57 3xx xxx xxxx: celular colombiano válido y distinto por petición
  return `+57310${String(Date.now() % 10_000).padStart(4, "0")}${String(i).padStart(3, "0")}`;
}

/** Cada "cliente" usa su propia conexión, como navegadores distintos. */
function newClient() {
  return createClient(url!, key!, { auth: { persistSession: false } });
}

async function findFreeSlots(client: SupabaseClient, serviceId: string, minCount: number) {
  const today = new Date();
  const to = new Date(today.getTime() + 28 * 86_400_000);
  const { data: dates, error } = await client.rpc("get_available_dates", {
    p_slug: SLUG,
    p_service_id: serviceId,
    p_from: today.toISOString().slice(0, 10),
    p_to: to.toISOString().slice(0, 10),
  });
  if (error) throw error;
  for (const date of (dates as string[]).reverse()) {
    const { data: slots, error: slotsError } = await client.rpc("get_available_slots", {
      p_slug: SLUG,
      p_service_id: serviceId,
      p_date: date,
    });
    if (slotsError) throw slotsError;
    if ((slots as Slot[]).length >= minCount) return slots as Slot[];
  }
  throw new Error("No hay suficientes horas libres para la prueba");
}

describe.skipIf(!url || !key)("Reservas concurrentes (Supabase local)", () => {
  let serviceId: string;

  beforeAll(async () => {
    const { data, error } = await newClient().rpc("get_public_barbershop", { p_slug: SLUG });
    if (error) throw error;
    expect(data, "Ejecuta npm run db:reset para cargar el seed").not.toBeNull();
    serviceId = (data as { services: { id: string; duration_min: number }[] }).services.find(
      (s) => s.duration_min === 30,
    )!.id;
  });

  afterAll(async () => {
    // Libera los horarios usados por la prueba.
    const client = newClient();
    await Promise.all(createdTokens.map((t) => client.rpc("cancel_booking_by_token", { p_token: t })));
  });

  it("25 clientes intentan la MISMA hora a la vez: solo 1 lo consigue", async () => {
    const [slot] = await findFreeSlots(newClient(), serviceId, 1);
    const attempts = 25;

    const results = await Promise.all(
      Array.from({ length: attempts }, (_, i) =>
        newClient().rpc("create_booking_with_ticket", {
          p_ticket: testTicket(),
          p_consent_version: CONSENT_VERSION,
          p_slug: SLUG,
          p_service_id: serviceId,
          p_starts_at: slot.starts_at,
          p_customer_name: `Cliente Concurrente ${i}`,
          p_customer_phone: uniquePhone(i),
        }),
      ),
    );

    const ok = results.filter((r) => !r.error);
    const conflicts = results.filter((r) => r.error?.message === "slot_unavailable");
    ok.forEach((r) => createdTokens.push((r.data as BookingResult).cancel_token));

    expect(ok).toHaveLength(1);
    expect(conflicts).toHaveLength(attempts - 1);
    expect(conflicts[0].status).toBe(409);
  });

  it("Reservas simultáneas en horas DISTINTAS: todas se guardan", async () => {
    const slots = await findFreeSlots(newClient(), serviceId, 12);
    // Horas separadas al menos 30 min (la duración del servicio) para que no se crucen.
    const distinct = slots.filter((_, i) => i % 2 === 0).slice(0, 5);

    const results = await Promise.all(
      distinct.map((slot, i) =>
        newClient().rpc("create_booking_with_ticket", {
          p_ticket: testTicket(),
          p_consent_version: CONSENT_VERSION,
          p_slug: SLUG,
          p_service_id: serviceId,
          p_starts_at: slot.starts_at,
          p_customer_name: `Cliente Paralelo ${i}`,
          p_customer_phone: uniquePhone(100 + i),
        }),
      ),
    );

    results.forEach((r) => {
      if (!r.error) createdTokens.push((r.data as BookingResult).cancel_token);
    });
    expect(results.map((r) => r.error?.message ?? "ok")).toEqual(distinct.map(() => "ok"));
  });

  it("Tras la reserva, la hora deja de aparecer como disponible", async () => {
    const client = newClient();
    const [slot] = await findFreeSlots(client, serviceId, 1);
    const { data, error } = await client.rpc("create_booking_with_ticket", {
          p_ticket: testTicket(),
          p_consent_version: CONSENT_VERSION,
      p_slug: SLUG,
      p_service_id: serviceId,
      p_starts_at: slot.starts_at,
      p_customer_name: "Cliente Verificación",
      p_customer_phone: uniquePhone(900),
    });
    expect(error).toBeNull();
    createdTokens.push((data as BookingResult).cancel_token);

    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(
      new Date(slot.starts_at),
    );
    const { data: after } = await client.rpc("get_available_slots", {
      p_slug: SLUG,
      p_service_id: serviceId,
      p_date: date,
    });
    expect((after as Slot[]).map((s) => s.starts_at)).not.toContain(slot.starts_at);
  });

  it("anon no puede leer reservas ni clientes directamente", async () => {
    const client = newClient();
    const bookings = await client.from("bookings" as never).select("*");
    const customers = await client.from("customers" as never).select("*");
    expect(bookings.error?.code).toBe("42501");
    expect(customers.error?.code).toBe("42501");
  });
});
