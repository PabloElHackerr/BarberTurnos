/**
 * Integración del flujo público (src/features/booking/service.ts) contra
 * Supabase local: el mismo código que ejecutan las Server Actions.
 */
import { readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import * as service from "@/features/booking/service";
import type { PublicBarbershop } from "@/features/booking/types";
import { fetchPrivacyNotice } from "@/features/privacy/notice";
import { normalizePhone } from "@/lib/phone";
import { createPublicClient } from "@/lib/supabase/public";

import { CONSENT_VERSION, testTicket } from "./helpers";

const hasEnv = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const SLUG = "barberia-el-estilo";
const tokens: string[] = [];

const runId = String(Date.now() % 1000).padStart(3, "0");
function phone(i: number) {
  return `320 ${runId} ${String(i).padStart(4, "0")}`;
}

describe.skipIf(!hasEnv)("Servicio de reservas públicas (Supabase local)", () => {
  const client = hasEnv ? createPublicClient() : (null as never);
  let shop: PublicBarbershop;
  let serviceId: string;

  async function firstFreeSlot() {
    const today = new Date();
    const to = new Date(today.getTime() + 25 * 86_400_000);
    const dates = await service.fetchAvailableDates(client, {
      slug: SLUG,
      serviceId,
      from: today.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
    });
    if (!dates.ok) throw new Error(dates.message);
    const date = dates.data.at(-1)!;
    const slots = await service.fetchAvailableSlots(client, { slug: SLUG, serviceId, date });
    if (!slots.ok) throw new Error(slots.message);
    return { date, slot: slots.data[0] };
  }

  beforeAll(async () => {
    shop = (await service.fetchPublicBarbershop(client, SLUG))!;
    serviceId = shop.services[0].id;
  });

  afterAll(async () => {
    await Promise.all(tokens.map((t) => service.cancelBookingByToken(client, t)));
  });

  it("la info pública trae servicios y horario, sin datos privados", () => {
    expect(shop.name).toBe("Barbería El Estilo");
    expect(shop.timezone).toBe("America/Bogota");
    expect(shop.currency).toBe("COP");
    expect(shop.services.length).toBeGreaterThan(0);
    expect(shop.opening_hours.length).toBeGreaterThan(0);
    expect(Object.keys(shop)).not.toContain("email");
    expect(Object.keys(shop)).not.toContain("plan");
  });

  it("una barbería inexistente devuelve null", async () => {
    expect(await service.fetchPublicBarbershop(client, "no-existe")).toBeNull();
  });

  it("reserva con teléfono en formato local, la guarda y la consulta por token", async () => {
    const { slot } = await firstFreeSlot();
    const created = await service.createBooking(client, {
      slug: SLUG,
      serviceId,
      startsAt: slot.startsAt,
      customer: { fullName: "Prueba Integración", phone: phone(1), email: "Prueba@Correo.com" },
      consentVersion: CONSENT_VERSION,
    }, testTicket());
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    tokens.push(created.data.cancel_token);
    expect(created.data.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(created.data.cancel_token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const details = await service.fetchBookingByToken(client, created.data.cancel_token);
    expect(details?.starts_at && new Date(details.starts_at).toISOString()).toBe(slot.startsAt);
    expect(details?.customer_name).toBe("Prueba Integración");
    expect(details?.can_cancel).toBe(true);
    // La página privada no expone el teléfono ni el correo del cliente.
    const customerPhone = normalizePhone(phone(1))!;
    expect(JSON.stringify(details)).not.toContain(customerPhone);
    expect(JSON.stringify(details)).not.toContain(customerPhone.slice(3));
    expect(JSON.stringify(details).toLowerCase()).not.toContain("prueba@correo.com");
  });

  it("si otro cliente toma la hora, responde slot_unavailable con mensaje claro", async () => {
    const { slot } = await firstFreeSlot();
    const first = await service.createBooking(client, {
      slug: SLUG,
      serviceId,
      startsAt: slot.startsAt,
      customer: { fullName: "Cliente Uno", phone: phone(2) },
      consentVersion: CONSENT_VERSION,
    }, testTicket());
    if (first.ok) tokens.push(first.data.cancel_token);
    const second = await service.createBooking(client, {
      slug: SLUG,
      serviceId,
      startsAt: slot.startsAt,
      customer: { fullName: "Cliente Dos", phone: phone(3) },
      consentVersion: CONSENT_VERSION,
    }, testTicket());
    expect(first.ok).toBe(true);
    expect(second).toEqual({
      ok: false,
      code: "slot_unavailable",
      message: "Ese horario acaba de ser reservado por otra persona. Por favor elige otro.",
    });
  });

  it("el texto de autorización vigente es el documentado para revisión legal", async () => {
    const notice = await fetchPrivacyNotice(client);
    expect(notice.version).toBe(CONSENT_VERSION);
    const doc = readFileSync("docs/legal/autorizacion-datos.md", "utf8");
    expect(doc).toContain(notice.version);
    expect(doc).toContain(notice.checkbox_text);
    expect(doc).toContain(notice.body);
  });

  it("sin la versión vigente de la autorización no se reserva", async () => {
    const { slot } = await firstFreeSlot();
    const input = { slug: SLUG, serviceId, startsAt: slot.startsAt, customer: { fullName: "Sin Permiso", phone: phone(5) } };
    const missing = await service.createBooking(client, { ...input, consentVersion: "" }, testTicket());
    expect(missing.ok ? "ok" : missing.code).toBe("validation_error");
    const old = await service.createBooking(client, { ...input, consentVersion: "2020-01-01" }, testTicket());
    expect(old.ok ? "ok" : old.code).toBe("consent_outdated");
  });

  it("rechaza datos inválidos antes de llegar a la base", async () => {
    const r = await service.createBooking(client, {
      slug: SLUG,
      serviceId,
      startsAt: new Date().toISOString(),
      customer: { fullName: "X", phone: "123" },
      consentVersion: CONSENT_VERSION,
    }, testTicket());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("validation_error");
  });

  it("cancelar libera la hora y no se puede cancelar dos veces", async () => {
    const { date, slot } = await firstFreeSlot();
    const created = await service.createBooking(client, {
      slug: SLUG,
      serviceId,
      startsAt: slot.startsAt,
      customer: { fullName: "Cliente Cancela", phone: phone(4) },
      consentVersion: CONSENT_VERSION,
    }, testTicket());
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const cancelled = await service.cancelBookingByToken(client, created.data.cancel_token, "Prueba");
    expect(cancelled.ok && cancelled.data.status).toBe("cancelled");

    const again = await service.cancelBookingByToken(client, created.data.cancel_token);
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.code).toBe("booking_already_cancelled");

    const slots = await service.fetchAvailableSlots(client, { slug: SLUG, serviceId, date });
    expect(slots.ok && slots.data.some((s) => s.startsAt === slot.startsAt)).toBe(true);
  });

  it("un token inventado no revela ninguna reserva", async () => {
    expect(await service.fetchBookingByToken(client, "x".repeat(43))).toBeNull();
    const r = await service.cancelBookingByToken(client, "x".repeat(43));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("booking_not_found");
  });
});
