/**
 * Panel administrativo contra Supabase local REAL, con el usuario administrador
 * del seed autenticado (mismas funciones y RLS que usa el panel).
 *
 * Requiere: npm run db:start && npm run db:reset (carga el seed).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { CONSENT_VERSION, testTicket } from "./helpers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SLUG = "barberia-el-estilo";
const SHOP_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN = { email: "admin@barberia.local", password: "barberia-local-123" };

type Slot = { starts_at: string; ends_at: string; staff_ids: string[] };

const createdBookingIds: string[] = [];
const createdBlockIds: string[] = [];
let seq = 0;

function phone() {
  seq += 1;
  return `+57311${String(Date.now() % 10_000).padStart(4, "0")}${String(seq).padStart(3, "0")}`;
}

function anonClient() {
  return createClient(url!, key!, { auth: { persistSession: false } });
}

async function adminClient() {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ ...ADMIN, options: { captchaToken: "XXXX.DUMMY.TOKEN.XXXX" } });
  if (error) throw error;
  return client;
}

async function freeSlots(client: SupabaseClient, serviceId: string, minCount: number) {
  const today = new Date();
  const to = new Date(today.getTime() + 28 * 86_400_000);
  const { data: dates, error } = await client.rpc("get_available_dates", {
    p_slug: SLUG,
    p_service_id: serviceId,
    p_from: today.toISOString().slice(0, 10),
    p_to: to.toISOString().slice(0, 10),
  });
  if (error) throw error;
  // Del final hacia atrás para no chocar con otras pruebas que usan los primeros días.
  for (const date of (dates as string[]).reverse()) {
    const { data, error: e } = await client.rpc("get_available_slots", { p_slug: SLUG, p_service_id: serviceId, p_date: date });
    if (e) throw e;
    if ((data as Slot[]).length >= minCount) return { date, slots: data as Slot[] };
  }
  throw new Error("No hay horas libres suficientes para la prueba");
}

describe.skipIf(!url || !key)("Panel administrativo (Supabase local)", () => {
  let admin: SupabaseClient;
  let serviceId: string;

  beforeAll(async () => {
    admin = await adminClient();
    const { data } = await anonClient().rpc("get_public_barbershop", { p_slug: SLUG });
    expect(data, "Ejecuta npm run db:reset para cargar el seed").not.toBeNull();
    serviceId = (data as { services: { id: string; duration_min: number }[] }).services.find((s) => s.duration_min === 30)!.id;
  });

  afterAll(async () => {
    if (!admin) return;
    for (const id of createdBookingIds) {
      await admin.rpc("admin_update_booking_status", { p_booking_id: id, p_status: "cancelled", p_reason: "limpieza de prueba" });
    }
    if (createdBlockIds.length) await admin.from("time_blocks").delete().in("id", createdBlockIds);
  });

  it("un visitante sin sesión no puede leer clientes ni usar funciones del panel", async () => {
    const anon = anonClient();
    const overview = await anon.from("customer_overview").select("id").limit(1);
    expect(overview.error?.code).toBe("42501");
    const stats = await anon.rpc("admin_dashboard_stats", { p_barbershop_id: SHOP_ID });
    expect(stats.error).not.toBeNull();
    const relink = await anon.rpc("admin_regenerate_booking_link", { p_booking_id: "00000000-0000-4000-8000-000000000000" });
    expect(relink.error).not.toBeNull();
  });

  it("el administrador ve los datos personales solo de su barbería", async () => {
    // Un cliente reserva por la página pública…
    const { slots } = await freeSlots(admin, serviceId, 3);
    const customerPhone = phone();
    const booked = await anonClient().rpc("create_booking_with_ticket", {
          p_ticket: testTicket(),
          p_consent_version: CONSENT_VERSION,
      p_slug: SLUG,
      p_service_id: serviceId,
      p_starts_at: slots[0].starts_at,
      p_customer_name: "Cliente Privado",
      p_customer_phone: customerPhone,
    });
    expect(booked.error).toBeNull();
    createdBookingIds.push((booked.data as { id: string }).id);

    // …y el panel ve su celular, pero solo clientes de esta barbería.
    const { data, error } = await admin.from("customer_overview").select("barbershop_id, phone_e164");
    expect(error).toBeNull();
    expect(data!.map((c) => c.phone_e164)).toContain(customerPhone);
    expect(new Set(data!.map((c) => c.barbershop_id))).toEqual(new Set([SHOP_ID]));
  });

  it("los indicadores del dashboard se calculan en la base de datos", async () => {
    const { data, error } = await admin.rpc("admin_dashboard_stats", { p_barbershop_id: SHOP_ID });
    expect(error).toBeNull();
    expect(data).toMatchObject({ timezone: "America/Bogota" });
    expect(typeof (data as { customers: number }).customers).toBe("number");
  });

  it("reserva manual + reserva pública simultáneas al mismo horario: solo una gana", async () => {
    const { slots } = await freeSlots(admin, serviceId, 3);
    const target = slots[0].starts_at;
    const publics = Array.from({ length: 8 }, () =>
      anonClient().rpc("create_booking_with_ticket", {
          p_ticket: testTicket(),
          p_consent_version: CONSENT_VERSION,
        p_slug: SLUG,
        p_service_id: serviceId,
        p_starts_at: target,
        p_customer_name: "Carrera Pública",
        p_customer_phone: phone(),
      }),
    );
    const manuals = Array.from({ length: 4 }, () =>
      admin.rpc("admin_create_booking", {
        p_barbershop_id: SHOP_ID,
        p_service_id: serviceId,
        p_starts_at: target,
        p_customer_name: "Carrera Manual",
        p_customer_phone: phone(),
      }),
    );
    const results = await Promise.all([...publics, ...manuals]);
    const ok = results.filter((r) => !r.error);
    const conflicts = results.filter((r) => r.error?.message === "slot_unavailable");
    expect(ok).toHaveLength(1);
    expect(conflicts).toHaveLength(results.length - 1);
    createdBookingIds.push((ok[0].data as { id: string }).id);
  });

  it("enlace nuevo: el anterior deja de funcionar y el nuevo sí", async () => {
    const { slots } = await freeSlots(admin, serviceId, 3);
    const created = await admin.rpc("admin_create_booking", {
      p_barbershop_id: SHOP_ID,
      p_service_id: serviceId,
      p_starts_at: slots[1].starts_at,
      p_customer_name: "Cliente Enlace",
      p_customer_phone: phone(),
    });
    expect(created.error).toBeNull();
    const booking = created.data as { id: string; cancel_token: string };
    createdBookingIds.push(booking.id);

    const relink = await admin.rpc("admin_regenerate_booking_link", { p_booking_id: booking.id });
    expect(relink.error).toBeNull();

    const anon = anonClient();
    const oldLookup = await anon.rpc("get_booking_by_token", { p_token: booking.cancel_token });
    const newLookup = await anon.rpc("get_booking_by_token", { p_token: relink.data as string });
    expect(oldLookup.data).toBeNull();
    expect(newLookup.data).toMatchObject({ customer_name: "Cliente Enlace" });
    // El token nunca se guarda en claro: la tabla no lo contiene.
    const row = await admin.from("bookings").select("*").eq("id", booking.id).single();
    expect(JSON.stringify(row.data)).not.toContain(relink.data as string);
  });

  it("un bloqueo (cita médica) oculta esas horas al público y al quitarlo vuelven", async () => {
    const { date, slots } = await freeSlots(admin, serviceId, 6);
    const start = slots[2].starts_at;
    const end = new Date(new Date(start).getTime() + 60 * 60_000).toISOString();

    const inserted = await admin
      .from("time_blocks")
      .insert({ barbershop_id: SHOP_ID, starts_at: start, ends_at: end, reason: "Cita médica (prueba)" })
      .select("id")
      .single();
    expect(inserted.error).toBeNull();
    createdBlockIds.push(inserted.data!.id);

    const anon = anonClient();
    const during = await anon.rpc("get_available_slots", { p_slug: SLUG, p_service_id: serviceId, p_date: date });
    const startsDuring = (during.data as Slot[]).map((s) => s.starts_at);
    expect(startsDuring).not.toContain(start);

    await admin.from("time_blocks").delete().eq("id", inserted.data!.id);
    const after = await anon.rpc("get_available_slots", { p_slug: SLUG, p_service_id: serviceId, p_date: date });
    expect((after.data as Slot[]).map((s) => s.starts_at)).toContain(start);
  });

  it("reprogramar libera la hora anterior; cancelar libera la nueva", async () => {
    const { date, slots } = await freeSlots(admin, serviceId, 8);
    const [first, , , , second] = slots;
    const created = await admin.rpc("admin_create_booking", {
      p_barbershop_id: SHOP_ID,
      p_service_id: serviceId,
      p_starts_at: first.starts_at,
      p_customer_name: "Cliente Reprogramar",
      p_customer_phone: phone(),
    });
    expect(created.error).toBeNull();
    const id = (created.data as { id: string }).id;
    createdBookingIds.push(id);

    const moved = await admin.rpc("admin_reschedule_booking", { p_booking_id: id, p_starts_at: second.starts_at });
    expect(moved.error).toBeNull();

    const anon = anonClient();
    const mid = ((await anon.rpc("get_available_slots", { p_slug: SLUG, p_service_id: serviceId, p_date: date })).data as Slot[]).map((s) => s.starts_at);
    expect(mid).toContain(first.starts_at);
    expect(mid).not.toContain(second.starts_at);

    const cancelled = await admin.rpc("admin_update_booking_status", { p_booking_id: id, p_status: "cancelled" });
    expect(cancelled.error).toBeNull();
    const end = ((await anon.rpc("get_available_slots", { p_slug: SLUG, p_service_id: serviceId, p_date: date })).data as Slot[]).map((s) => s.starts_at);
    expect(end).toContain(second.starts_at);
  });

  it("no se puede marcar como atendida una cita que aún no empieza", async () => {
    const { slots } = await freeSlots(admin, serviceId, 3);
    const created = await admin.rpc("admin_create_booking", {
      p_barbershop_id: SHOP_ID,
      p_service_id: serviceId,
      p_starts_at: slots[2].starts_at,
      p_customer_name: "Cliente Futuro",
      p_customer_phone: phone(),
    });
    const id = (created.data as { id: string }).id;
    createdBookingIds.push(id);
    const result = await admin.rpc("admin_update_booking_status", { p_booking_id: id, p_status: "completed" });
    expect(result.error?.message).toBe("booking_not_started");
  });

  it("solo se pueden editar las notas internas de una reserva, no su precio ni su estado", async () => {
    const { data } = await admin.from("bookings").select("id").eq("barbershop_id", SHOP_ID).limit(1).single();
    const notes = await admin.from("bookings").update({ internal_notes: "Prefiere tijera" }).eq("id", data!.id).select("id");
    expect(notes.error).toBeNull();
    const price = await admin.from("bookings").update({ price: 1 }).eq("id", data!.id);
    expect(price.error?.code).toBe("42501");
    const status = await admin.from("bookings").update({ status: "completed" }).eq("id", data!.id);
    expect(status.error?.code).toBe("42501");
  });
});
