/** Turnstile real (requiere internet) con las claves de prueba oficiales de Cloudflare. */
import { expect, it } from "vitest";

import { TURNSTILE_DUMMY_TOKEN, verifyTurnstile } from "@/features/captcha/verify";

const base = { token: TURNSTILE_DUMMY_TOKEN, action: "reserva" };

it("la clave que siempre aprueba, aprueba", async () => {
  expect(await verifyTurnstile({ ...base, secret: "1x0000000000000000000000000000000AA" })).toBe("ok");
});

it("la clave que siempre falla, falla", async () => {
  expect(await verifyTurnstile({ ...base, secret: "2x0000000000000000000000000000000AA" })).toBe("failed");
});

it("un token ya gastado se rechaza", async () => {
  expect(await verifyTurnstile({ ...base, secret: "3x0000000000000000000000000000000AA" })).toBe("failed");
});
