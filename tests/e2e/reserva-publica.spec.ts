import { expect, test } from "@playwright/test";

import { SLUG, chooseSlot, confirmBooking, fillDetails, goToReview, sql, uniquePhone } from "./helpers";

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
  await goToReview(page);
  await confirmBooking(page);
});

test.describe("captcha rechazado por Cloudflare", () => {
  test.use({ baseURL: "http://localhost:3101" });

  test("no se emite ticket, no se guarda nada y la hora sigue libre", async ({ page }) => {
    const phone = uniquePhone();
    const { time } = await chooseSlot(page);
    await fillDetails(page, "Bot Rechazado", phone);
    await page.getByRole("button", { name: "Revisar reserva" }).click();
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
