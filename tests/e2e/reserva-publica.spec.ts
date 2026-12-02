import { expect, test } from "@playwright/test";

import { SLUG, chooseSlot, confirmBooking, fillDetails, goToReview, sql, submitDetails, uniquePhone } from "./helpers";

test("reservar, abrir Mi cita por el enlace privado y cancelar", async ({ page }) => {
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));

  await chooseSlot(page);
  await fillDetails(page, "Cliente Punta a Punta");
  await goToReview(page);
  await confirmBooking(page);

  // El token privado nunca viaja en una URL que llegue al servidor.
  const token = new URL(page.url()).hash.slice(1);
  expect(token).toMatch(/^[\w-]{43}$/);
  expect(urls.filter((u) => u.split("#")[0].includes(token))).toEqual([]);

  await page.reload();
  await expect(page.getByText("Cliente Punta a Punta")).toBeVisible();
  await page.getByRole("button", { name: /Cancelar/ }).first().click();
  await page.getByRole("button", { name: "Sí, cancelar cita" }).click();
  await expect(page.getByText(/fue cancelada/i).first()).toBeVisible();
});

test("si otra persona gana el horario, avisa y permite elegir otro con los mismos datos", async ({ page, browser }) => {
  await chooseSlot(page);
  await fillDetails(page, "Cliente Lento");
  await goToReview(page);

  const other = await browser.newPage();
  await chooseSlot(other);
  await fillDetails(other, "Cliente Rápido");
  await goToReview(other);
  await confirmBooking(other);
  await other.close();

  await page.getByRole("button", { name: "Confirmar reserva" }).click();
  await expect(page.getByText(/acaba de ser reservado por otra persona/)).toBeVisible();

  await page.getByRole("button", { name: /[ap]\.\s?m\./ }).first().click();
  await expect(page.getByLabel("Nombre completo")).toHaveValue("Cliente Lento");
  // La autorización nunca viene marcada, ni al volver a este paso.
  const consent = page.getByRole("checkbox", { name: /Autorizo/ });
  await expect(consent).not.toBeChecked();
  await consent.check();
  await goToReview(page);
  await confirmBooking(page);
});

test.describe("captcha rechazado por Cloudflare", () => {
  test.use({ baseURL: "http://localhost:3101" });

  test("no se emite ticket, no se guarda nada y la hora sigue libre", async ({ page }) => {
    const phone = uniquePhone();
    const { time } = await chooseSlot(page);
    await fillDetails(page, "Bot Rechazado", phone);
    await submitDetails(page);
    await expect(page.getByText(/No pudimos comprobar que eres una persona/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tus datos" })).toBeVisible();

    expect(sql(`select count(*) from customers where phone_e164 = '+57${phone}'`)).toBe("0");
    expect((await chooseSlot(page)).time).toBe(time);
  });
});

test("si Cloudflare no carga, no se puede reservar y se explica por qué", async ({ page }) => {
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
  await chooseSlot(page);
  await fillDetails(page, "Sin Captcha");
  await expect(page.getByText(/No pudimos cargar la verificación de seguridad/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Revisar reserva" })).toBeDisabled();

  await page.unroute("https://challenges.cloudflare.com/**");
  await page.getByRole("button", { name: "Reintentar" }).click();
  await goToReview(page);
});

test("superado el límite por conexión, explica que intente más tarde", async ({ page }) => {
  await chooseSlot(page);
  await fillDetails(page, "Primera Reserva");
  await goToReview(page);
  await confirmBooking(page);

  sql(`update barbershops set max_bookings_per_ip_hour = 1 where slug = '${SLUG}'`);
  try {
    await chooseSlot(page);
    await fillDetails(page, "Segunda Reserva");
    await goToReview(page);
    await page.getByRole("button", { name: "Confirmar reserva" }).click();
    await expect(page.getByText(/demasiadas reservas desde esta conexión/)).toBeVisible();
  } finally {
    sql(`update barbershops set max_bookings_per_ip_hour = 1000 where slug = '${SLUG}'`);
  }
});

test("sin autorizar el tratamiento de datos no se puede reservar; al aceptar queda registrado", async ({ page, context }) => {
  await chooseSlot(page);
  const consent = page.getByRole("checkbox", { name: /Autorizo a Barbería El Estilo/ });
  await expect(consent).not.toBeChecked();

  const phone = await fillDetails(page, "Cliente Autoriza");
  await consent.uncheck();
  await submitDetails(page);
  await expect(page.getByText("Para reservar debes autorizar el tratamiento de tus datos")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tus datos" })).toBeVisible();

  const [policy] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("link", { name: /política de tratamiento/ }).click(),
  ]);
  await expect(policy.getByRole("heading", { name: "Tus derechos" })).toBeVisible();
  await expect(policy.getByText("{{")).toHaveCount(0);
  await policy.close();

  await consent.check();
  await goToReview(page);
  await confirmBooking(page);
  expect(
    sql(`select c.notice_version || ' ' || (c.accepted_at > now() - interval '1 minute')
         from customer_consents c join customers u on u.id = c.customer_id where u.phone_e164 = '+57${phone}'`),
  ).toBe("2026-12-02 true");
});

test("reservar con el celular de un cliente existente no revela ni cambia sus datos", async ({ page }) => {
  const phone = uniquePhone();
  sql(`insert into customers (barbershop_id, full_name, phone_e164, email)
       select id, 'Registrada Ficticia', '+57${phone}', 'registrada@ejemplo.test' from barbershops where slug = '${SLUG}'`);
  // Todo lo que llega al navegador, no solo lo que se ve.
  const bodies: Promise<string>[] = [];
  page.on("response", (r) => {
    if (/text|json/.test(r.headers()["content-type"] ?? "")) bodies.push(r.text().catch(() => ""));
  });
  await chooseSlot(page);
  await fillDetails(page, "Otra Persona", phone);
  await page.getByLabel(/Correo/).fill("otra@ejemplo.test");
  await goToReview(page);
  await confirmBooking(page);
  await expect(page.getByText("Otra Persona")).toBeVisible();
  const received = (await Promise.all(bodies)).join("\n") + (await page.content());
  expect(received).toContain("Otra Persona");
  expect(received).not.toMatch(/Registrada Ficticia|registrada@ejemplo\.test/);
  expect(sql(`select full_name || '|' || email from customers where phone_e164 = '+57${phone}'`)).toBe("Registrada Ficticia|registrada@ejemplo.test");
});

test("doble toque en «Confirmar reserva»: se guarda una sola", async ({ page }) => {
  await chooseSlot(page);
  const phone = await fillDetails(page, "Doble Toque");
  await goToReview(page);
  await page.getByRole("button", { name: "Confirmar reserva" }).dblclick();
  await page.waitForURL(/\/cita\?nueva=1#/);
  expect(sql(`select count(*) from bookings b join customers c on c.id = b.customer_id where c.phone_e164 = '+57${phone}'`)).toBe("1");
});

test("se pierde la respuesta después de guardar: reintentar no duplica y explica qué hacer", async ({ page }) => {
  await chooseSlot(page);
  const phone = await fillDetails(page, "Respuesta Perdida");
  await goToReview(page);
  let lost = false;
  await page.route("**/reservar/**", async (route) => {
    if (lost || route.request().method() !== "POST") return route.fallback();
    lost = true;
    await route.fetch(); // el servidor guarda la reserva…
    await route.abort("connectionreset"); // …pero la respuesta no llega al celular
  });
  await page.getByRole("button", { name: "Confirmar reserva" }).click();
  await expect(page.getByText(/Ocurrió un error inesperado/)).toBeVisible();
  await page.getByRole("button", { name: "Confirmar reserva" }).click();
  await expect(page.getByText(/ya quedó guardada/)).toBeVisible();
  expect(sql(`select count(*) from bookings b join customers c on c.id = b.customer_id where c.phone_e164 = '+57${phone}'`)).toBe("1");
});
