/**
 * Ataques contra la API pública de Supabase saltándose Next.js: sin un ticket
 * firmado por el servidor no se puede reservar.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { createClient } from "@supabase/supabase-js";
import { beforeAll, afterEach, describe, expect, it } from "vitest";

import { signBookingTicket } from "@/features/booking/ticket";

import { CONSENT_VERSION, SLUG, testTicket } from "./helpers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const ADMIN = { email: "admin@barberia.local", password: "barberia-local-123" };
const anon = () => createClient(url, key, { auth: { persistSession: false } });

const tokens: string[] = [];
let seq = 0;
const phone = () => `+57312${String(Date.now() % 10_000).padStart(4, "0")}${String(++seq).padStart(3, "0")}`;

describe.skipIf(!url || !key)("Ticket de reserva (Supabase local)", () => {
  let serviceId: string;
  let starts: string[];

  beforeAll(async () => {
    const shop = await anon().rpc("get_public_barbershop", { p_slug: SLUG });
    serviceId = (shop.data as { services: { id: string; duration_min: number }[] }).services.find((s) => s.duration_min === 30)!.id;
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const dates = await anon().rpc("get_available_dates", { p_slug: SLUG, p_service_id: serviceId, p_from: day(0), p_to: day(28) });
    const date = (dates.data as string[]).at(-1)!;
    const slots = await anon().rpc("get_available_slots", { p_slug: SLUG, p_service_id: serviceId, p_date: date });
    // Una de cada dos: 30 min de separación para que no se solapen.
    starts = (slots.data as { starts_at: string }[]).map((s) => s.starts_at).filter((_, i) => i % 2 === 0);
  });

  // Cada prueba deja libres sus horas para la siguiente.
  afterEach(async () => {
    for (const t of tokens.splice(0)) await anon().rpc("cancel_booking_by_token", { p_token: t });
  });

  async function book(ticket: string | null, startsAt: string, client = anon()) {
    const r = await client.rpc("create_booking_with_ticket", {
      p_ticket: ticket,
      p_consent_version: CONSENT_VERSION,
      p_slug: SLUG,
      p_service_id: serviceId,
      p_starts_at: startsAt,
      p_customer_name: "Prueba Ticket",
      p_customer_phone: phone(),
    });
    if (!r.error) tokens.push((r.data as { cancel_token: string }).cancel_token);
    return r;
  }

  it("la función antigua ya no se puede llamar directamente, ni con sesión del panel", async () => {
    const args = {
      p_slug: SLUG,
      p_service_id: serviceId,
      p_starts_at: starts[0],
      p_customer_name: "Bot",
      p_customer_phone: phone(),
    };
    expect((await anon().rpc("create_public_booking", args)).error?.code).toBe("42501");
    const admin = anon();
    expect((await admin.auth.signInWithPassword({ ...ADMIN, options: { captchaToken: "XXXX.DUMMY.TOKEN.XXXX" } })).error).toBeNull();
    expect((await admin.rpc("create_public_booking", args)).error?.code).toBe("42501");
  });

  it("rechaza tickets ausentes, inventados, alterados, de otra barbería o caducados", async () => {
    const valid = testTicket();
    const otherIp = valid.split(".").map((p, i) => (i === 4 ? "0".repeat(64) : p)).join(".");
    const cases: [string | null, string][] = [
      [null, "ticket_invalid"],
      ["", "ticket_invalid"],
      ["v1.x", "ticket_invalid"],
      [otherIp, "ticket_invalid"],
      [signBookingTicket("f".repeat(64), { slug: SLUG, ip: "x" }), "ticket_invalid"],
      [testTicket({ slug: "otra-barberia" }), "ticket_invalid"],
      [testTicket({ issuedAt: new Date(Date.now() + 5 * 60_000) }), "ticket_invalid"],
      [testTicket({ issuedAt: new Date(Date.now() - 11 * 60_000) }), "ticket_expired"],
    ];
    for (const [ticket, expected] of cases) {
      expect((await book(ticket, starts[0])).error?.message).toBe(expected);
    }
  });

  it("un ticket sirve una sola vez, incluso con 10 usos simultáneos en horas distintas", async () => {
    const ticket = testTicket();
    const results = await Promise.all(starts.slice(0, 10).map((s) => book(ticket, s)));
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(results.filter((r) => r.error?.message === "ticket_used")).toHaveLength(results.length - 1);
  });

  it("límite por IP: de 14 reservas simultáneas desde la misma conexión entran exactamente 10", async () => {
    const ip = `abuso-${Date.now()}`;
    const results = await Promise.all(starts.slice(0, 14).map((s) => book(testTicket({ ip }), s)));
    expect(results.filter((r) => !r.error)).toHaveLength(10);
    expect(results.filter((r) => r.error?.message === "rate_limited")).toHaveLength(4);
    // Desde otra conexión se sigue pudiendo.
    const failed = results.findIndex((r) => r.error);
    expect((await book(testTicket(), starts[failed])).error).toBeNull();
  });

  it("límite por IP con 4 procesos independientes a la vez, como instancias serverless: entran exactamente 10", async () => {
    const ip = `instancias-${Date.now()}`;
    const bodies = starts.slice(0, 16).map((s) => ({
      p_ticket: testTicket({ ip }),
      p_consent_version: CONSENT_VERSION,
      p_slug: SLUG,
      p_service_id: serviceId,
      p_starts_at: s,
      p_customer_name: "Prueba Instancias",
      p_customer_phone: phone(),
    }));
    expect(bodies).toHaveLength(16);
    // Cada proceso tiene su propia memoria; todos empiezan en el mismo instante.
    const script = `
      const { url, key, at, bodies } = JSON.parse(process.argv[1]);
      await new Promise((r) => setTimeout(r, at - Date.now()));
      const out = await Promise.all(bodies.map(async (b) => (await fetch(url + "/rest/v1/rpc/create_booking_with_ticket", {
        method: "POST", headers: { apikey: key, "content-type": "application/json" }, body: JSON.stringify(b) })).json()));
      console.log(JSON.stringify(out));`;
    const at = Date.now() + 1500;
    const outputs = await Promise.all(
      [0, 1, 2, 3].map((n) =>
        promisify(execFile)(process.execPath, [
          "--input-type=module", "-e", script, "--",
          JSON.stringify({ url, key, at, bodies: bodies.filter((_, i) => i % 4 === n) }),
        ]),
      ),
    );
    const results = outputs.flatMap((o) => JSON.parse(o.stdout) as { cancel_token?: string; message?: string }[]);
    for (const r of results) if (r.cancel_token) tokens.push(r.cancel_token);
    expect(results.filter((r) => r.cancel_token)).toHaveLength(10);
    expect(results.filter((r) => r.message === "rate_limited")).toHaveLength(6);
  });

  it("si la hora estaba ocupada, el ticket no se gasta y sirve para otra", async () => {
    const free = starts.slice(11);
    expect((await book(testTicket(), free[0])).error).toBeNull();
    const ticket = testTicket();
    expect((await book(ticket, free[0])).error?.message).toBe("slot_unavailable");
    expect((await book(ticket, free[1])).error).toBeNull();
    expect((await book(ticket, free[2])).error?.message).toBe("ticket_used");
  });
});
