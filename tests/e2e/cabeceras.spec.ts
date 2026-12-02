import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { ADMIN_STATE, BOOKING_URL, chooseSlot } from "./helpers";

/** Recoge bloqueos de CSP y errores de hidratación. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (/content.security.policy|hydrat/i.test(m.text()) && !m.location().url.includes("challenges.cloudflare.com")) problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(e.message));
  return problems;
}

async function checkAccessibility(page: Page, path: string) {
  // Durante las transiciones el texto está a media opacidad.
  await page.waitForTimeout(800);
  // El marco de Turnstile es de Cloudflare.
  const { violations } = await new AxeBuilder({ page }).exclude("iframe").analyze();
  const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect.soft(serious.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 8).join(" | ")}`)).toEqual([]);
}

test("cabeceras: nonce distinto en cada petición y aplicado a los scripts", async ({ request }) => {
  const nonces = new Set<string>();
  for (const path of ["/", "/login", "/recuperar", "/auth/restablecer", BOOKING_URL, "/no-existe"]) {
    const response = await request.get(path);
    const csp = response.headers()["content-security-policy"];
    const nonce = csp?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce, path).toBeTruthy();
    nonces.add(nonce!);
    const scripts = (await response.text()).match(/<script\b[^>]*>/g) ?? [];
    expect(scripts.length, path).toBeGreaterThan(0);
    for (const tag of scripts) expect(tag, path).toContain(`nonce="${nonce}"`);
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    expect(response.headers()["strict-transport-security"]).toBeUndefined(); // local: sin HTTPS
  }
  expect(nonces.size).toBe(6);
});

test("un script inyectado no se ejecuta", async ({ page }) => {
  await page.goto(BOOKING_URL);
  const result = await page.evaluate(async () => {
    const blocked: string[] = [];
    document.addEventListener("securitypolicyviolation", (e) => blocked.push(e.effectiveDirective));
    const div = document.createElement("div");
    div.innerHTML = `<img src="/no-existe.png" onerror="window.__xss = true">`;
    document.body.append(div);
    await new Promise((r) => setTimeout(r, 1000));
    return { ran: "__xss" in window, blocked };
  });
  expect(result).toEqual({ ran: false, blocked: ["script-src-attr"] });
});

test("páginas públicas: sin bloqueos de CSP y accesibles", async ({ page }) => {
  const problems = watch(page);
  for (const path of ["/", "/login", "/recuperar", "/auth/restablecer", `${BOOKING_URL}/privacidad`, `${BOOKING_URL}/cita`, BOOKING_URL]) {
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await checkAccessibility(page, path);
  }
  await chooseSlot(page);
  await checkAccessibility(page, "reserva: datos");
  expect(problems).toEqual([]);
});

test.describe("panel", () => {
  test.use({ storageState: ADMIN_STATE });
  test("sin bloqueos de CSP y accesible", async ({ page }) => {
    const problems = watch(page);
    for (const path of ["/admin", "/admin/turnos", "/admin/turnos?nueva=1", "/admin/calendario", "/admin/clientes", "/admin/horarios", "/admin/horarios?tab=bloqueos", "/admin/horarios?tab=especiales", "/admin/servicios", "/admin/configuracion", "/admin/cuenta"]) {
      await page.goto(path);
      await expect(page.getByRole("heading").first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      await checkAccessibility(page, path);
    }
    expect(problems).toEqual([]);
  });
});
