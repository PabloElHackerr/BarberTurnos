import { expect, test } from "@playwright/test";

import { ADMIN_STATE, BOOKING_URL, sql } from "./helpers";

/*
 * Pantallas de error. El fallo se provoca de verdad en la base LOCAL retirando un permiso,
 * y se devuelve antes de pulsar "Reintentar".
 */
const PUBLIC_FN = "function public.get_public_barbershop(text)";

test("error.tsx: si la página pública no carga, lo explica sin detalles técnicos y Reintentar funciona", async ({ page }) => {
  sql(`revoke execute on ${PUBLIC_FN} from anon`);
  try {
    await page.goto(BOOKING_URL);
    await expect(page.getByRole("heading", { name: "No pudimos cargar la página" })).toBeVisible();
    expect(await page.locator("body").innerText()).not.toMatch(/permission|denied|get_public|42501|supabase/i);
  } finally {
    sql(`grant execute on ${PUBLIC_FN} to anon`);
  }
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByRole("button", { name: /Corte tradicional/ }).first()).toBeVisible();
});

test.describe("panel", () => {
  test.use({ storageState: ADMIN_STATE });
  test("admin/error.tsx: falla una sección, el menú sigue y Reintentar funciona", async ({ page }) => {
    sql("revoke select on public.customer_overview from authenticated");
    try {
      await page.goto("/admin/clientes");
      await expect(page.getByRole("heading", { name: "No se pudo cargar esta sección" })).toBeVisible();
      await expect(page.getByRole("banner").or(page.getByRole("complementary")).locator("visible=true").first()).toBeVisible();
      expect(await page.locator("body").innerText()).not.toMatch(/permission|denied|customer_overview/i);
    } finally {
      sql("grant select on public.customer_overview to authenticated");
    }
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByRole("heading", { name: "Clientes" })).toBeVisible();
  });
});

test("global-error.tsx: si falla el marco de toda la app, muestra su propia página y Reintentar funciona", async ({ page }) => {
  // Los avisos (Toaster) viven en el layout raíz, fuera de error.tsx: se hace fallar su arranque
  // (registra "keydown" con dos argumentos; React siempre pasa tres).
  await page.addInitScript(() => {
    const original = document.addEventListener.bind(document);
    (window as unknown as { falla: boolean }).falla = true;
    document.addEventListener = ((type: string, ...rest: [EventListener, boolean?]) => {
      if (type === "keydown" && rest.length === 1 && (window as unknown as { falla: boolean }).falla) {
        throw new Error("fallo de prueba");
      }
      original(type, ...rest);
    }) as typeof document.addEventListener;
  });
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Algo salió mal" })).toBeVisible();
  await expect(page.getByText("fallo de prueba")).toHaveCount(0);
  await page.evaluate(() => void ((window as unknown as { falla: boolean }).falla = false));
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByLabel("Correo electrónico")).toBeVisible();
});
