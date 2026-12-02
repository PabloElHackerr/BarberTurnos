import { expect, test } from "@playwright/test";

import { ADMIN, STAFF, clearMailbox, countEmailsTo, lastEmailTo, login, resetStaffUser, sql } from "./helpers";

test.beforeEach(resetStaffUser);

test("mismo mensaje con contraseña errónea y con un correo que no existe; luego se puede entrar", async ({ page }) => {
  await login(page, { ...STAFF, password: "equivocada-99" });
  await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
  await login(page, { email: "nadie@barberia.local", password: "equivocada-99" });
  await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
  await login(page, STAFF);
  await expect(page).toHaveURL(/\/admin$/);
});

test("si el captcha no carga, no se puede iniciar sesión", async ({ page }) => {
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
  await page.goto("/login");
  await expect(page.getByText(/No pudimos cargar la verificación/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Entrar al panel" })).toBeDisabled();
});

test("recuperar la contraseña por correo y luego cambiarla desde el panel", async ({ page, browser }) => {
  await clearMailbox();
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));

  await page.goto("/recuperar");
  await page.getByLabel("Correo electrónico").fill(STAFF.email);
  const send = page.getByRole("button", { name: "Enviar enlace" });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.getByText(/Si ese correo tiene una cuenta/)).toBeVisible();

  const path = (await lastEmailTo(STAFF.email)).match(/href="[^"]*?(\/auth\/restablecer#[^"]+)"/)![1];
  const token = path.split("#")[1];

  // Otra sesión abierta con la contraseña vieja debe cerrarse.
  const old = await browser.newPage();
  await login(old, STAFF);
  await expect(old).toHaveURL(/\/admin$/);

  await page.goto(path);
  await page.getByLabel("Contraseña nueva", { exact: true }).fill("corta1");
  await page.getByLabel("Repite la contraseña nueva").fill("corta1");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.getByText("Usa al menos 10 caracteres")).toBeVisible();

  await page.getByLabel("Contraseña nueva", { exact: true }).fill("nueva-segura-2026");
  await page.getByLabel("Repite la contraseña nueva").fill("nueva-segura-2026");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.getByText(/Contraseña actualizada. Inicia sesión/)).toBeVisible();
  expect(urls.filter((u) => u.split("#")[0].includes(token))).toEqual([]);

  // La sesión abierta con la contraseña vieja ya no se puede renovar.
  expect(Number(sql(`select count(*) from auth.sessions s join auth.users u on u.id = s.user_id where u.email = '${STAFF.email}'`))).toBe(0);

  // El enlace solo sirve una vez.
  const again = await browser.newPage();
  await again.goto(path);
  await again.getByLabel("Contraseña nueva", { exact: true }).fill("otra-distinta-2026");
  await again.getByLabel("Repite la contraseña nueva").fill("otra-distinta-2026");
  await again.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(again.getByText(/no es válido o ya venció/)).toBeVisible();

  await login(page, { ...STAFF, password: "nueva-segura-2026" });
  await expect(page).toHaveURL(/\/admin$/);

  // Cambio desde el panel: exige la contraseña actual.
  await page.getByRole("button", { name: "Menú de usuario" }).click();
  await page.getByRole("menuitem", { name: "Cambiar contraseña" }).click();
  const change = async (current: string) => {
    await page.getByLabel("Contraseña actual").fill(current);
    await page.getByLabel("Contraseña nueva", { exact: true }).fill("tercera-clave-2026");
    await page.getByLabel("Repite la contraseña nueva").fill("tercera-clave-2026");
    await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  };
  await change("no-es-la-actual-1");
  await expect(page.getByText("La contraseña actual no es correcta.")).toBeVisible();
  await change("nueva-segura-2026");
  await expect(page.getByText(/Contraseña actualizada/)).toBeVisible();

  await login(again, { ...STAFF, password: "tercera-clave-2026" });
  await expect(again).toHaveURL(/\/admin$/);
  await again.close();
  await old.close();
});

test("pedir recuperación de un correo inexistente responde igual y no envía nada", async ({ page }) => {
  await clearMailbox();
  await page.goto("/recuperar");
  await page.getByLabel("Correo electrónico").fill("nadie@barberia.local");
  const send = page.getByRole("button", { name: "Enviar enlace" });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.getByText(/Si ese correo tiene una cuenta/)).toBeVisible();
  expect(await countEmailsTo("nadie@barberia.local")).toBe(0);
});

test("un enlace de recuperación mal formado se explica", async ({ page }) => {
  await page.goto("/auth/restablecer#x");
  await expect(page.getByText(/incompleto o no es válido/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Solicitar un enlace nuevo" })).toBeVisible();
});

test("el inicio de sesión no redirige fuera de la app", async ({ page }) => {
  await login(page, ADMIN, "/login?next=https://evil.example");
  await expect(page).toHaveURL(/localhost:3100\/admin$/);
});
