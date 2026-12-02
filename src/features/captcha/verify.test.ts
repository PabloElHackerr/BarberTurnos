import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isTurnstileTestSecret, verifyTurnstile } from "./verify";

const params = { secret: "0xREAL", token: "token", action: "reserva" };
const reply = (body: unknown) => vi.fn<typeof fetch>(async () => Response.json(body));

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("verifyTurnstile", () => {
  it("acepta un token válido para la misma acción", async () => {
    expect(await verifyTurnstile(params, reply({ success: true, action: "reserva" }))).toBe("ok");
  });

  it("rechaza tokens inválidos, repetidos o de otro formulario", async () => {
    expect(await verifyTurnstile(params, reply({ success: false, "error-codes": ["invalid-input-response"] }))).toBe("failed");
    expect(await verifyTurnstile(params, reply({ success: false, "error-codes": ["timeout-or-duplicate"] }))).toBe("failed");
    expect(await verifyTurnstile(params, reply({ success: true, action: "login" }))).toBe("failed");
    expect(await verifyTurnstile(params, reply({ success: true }))).toBe("failed");
  });

  it("no consulta a Cloudflare si el token falta o es enorme", async () => {
    const fetcher = reply({ success: true });
    expect(await verifyTurnstile({ ...params, token: "" }, fetcher)).toBe("failed");
    expect(await verifyTurnstile({ ...params, token: "x".repeat(2049) }, fetcher)).toBe("failed");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("falla cerrado si Cloudflare no responde, responde basura o hay mala configuración", async () => {
    const down = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await verifyTurnstile(params, down)).toBe("unavailable");
    expect(await verifyTurnstile(params, vi.fn<typeof fetch>(async () => new Response("<html>502</html>")))).toBe("unavailable");
    expect(await verifyTurnstile(params, reply({ success: false, "error-codes": ["internal-error"] }))).toBe("unavailable");
    expect(await verifyTurnstile(params, reply({ success: false, "error-codes": ["invalid-input-secret"] }))).toBe("unavailable");
  });

  it("reintenta una vez un corte pasajero, con la misma clave de idempotencia", async () => {
    const flaky = reply({ success: true, action: "reserva" });
    flaky.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await verifyTurnstile(params, flaky)).toBe("ok");
    const keys = flaky.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).idempotency_key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);

    const down = vi.fn<typeof fetch>(async () => Promise.reject(new TypeError("fetch failed")));
    expect(await verifyTurnstile(params, down)).toBe("unavailable");
    expect(down).toHaveBeenCalledTimes(2);
  });

  it("nunca registra el secreto ni el token", async () => {
    await verifyTurnstile({ ...params, secret: "SECRETO", token: "TOKEN" }, reply({ success: false, "error-codes": ["internal-error"] }));
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).not.toContain("SECRETO");
    expect(logged).not.toContain("TOKEN");
  });
});

it("reconoce las claves de prueba", () => {
  expect(isTurnstileTestSecret("1x0000000000000000000000000000000AA")).toBe(true);
  expect(isTurnstileTestSecret("0x4AAAAAAAxxxxxxxxxxxxxxxxxxxxxxAA")).toBe(false);
});
