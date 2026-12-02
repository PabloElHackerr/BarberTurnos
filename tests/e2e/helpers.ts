import { execFileSync } from "node:child_process";

import { expect, type Page } from "@playwright/test";

export const SLUG = "barberia-el-estilo";
export const BOOKING_URL = `/reservar/${SLUG}`;

/** Celular colombiano distinto en cada llamada. */
export function uniquePhone() {
  return `315${String(Date.now()).slice(-5)}${String(Math.floor(Math.random() * 100)).padStart(2, "0")}`;
}

/** Abre el flujo, elige servicio, el último día disponible del mes visible y la primera hora. */
export async function chooseSlot(page: Page, service: RegExp = /Corte tradicional/) {
  await page.goto(BOOKING_URL);
  await page.getByRole("button", { name: service }).first().click();
  await expect(page.getByRole("heading", { name: "Elige fecha y hora" })).toBeVisible();
  await page.locator("[data-day] button:enabled").last().click();
  const slot = page.getByRole("button", { name: /[ap]\.\s?m\./ }).first();
  await expect(slot).toBeVisible();
  const time = (await slot.innerText()).trim();
  await slot.click();
  await expect(page.getByRole("heading", { name: "Tus datos" })).toBeVisible();
  return { time };
}

export async function fillDetails(page: Page, name: string, phone = uniquePhone()) {
  await page.getByLabel("Nombre completo").fill(name);
  await page.getByLabel("Celular o WhatsApp").fill(phone);
  await page.getByRole("checkbox", { name: /Autorizo/ }).check();
  return phone;
}

/**
 * El botón se habilita cuando Turnstile entrega su token. Se espera a verlo habilitado antes
 * de pulsar: en la emulación táctil, un clic en el mismo milisegundo se pierde en el iframe
 * de Cloudflare (medido: 48/48 correctos con esta espera; una persona no llega a ese instante).
 */
export async function submitDetails(page: Page) {
  const button = page.getByRole("button", { name: "Revisar reserva" });
  await expect(button).toBeEnabled();
  await button.click();
}

export async function goToReview(page: Page) {
  await submitDetails(page);
  await expect(page.getByRole("heading", { name: "Revisa y confirma" })).toBeVisible();
}

export async function confirmBooking(page: Page) {
  await page.getByRole("button", { name: "Confirmar reserva" }).click();
  await page.waitForURL(/\/cita\?nueva=1#/);
  await expect(page.getByText(/Tu cita quedó reservada/)).toBeVisible();
}

/** Consulta directa a la base LOCAL, para comprobar qué se guardó o preparar un escenario. */
export function sql(query: string): string {
  return execFileSync("docker", ["exec", "-i", "supabase_db_barber", "psql", "-U", "postgres", "-tA", "-v", "ON_ERROR_STOP=1"], {
    input: query,
    encoding: "utf8",
  }).trim();
}

export const ADMIN = { email: "admin@barberia.local", password: "barberia-local-123" };
/** Usuario con rol barbero, creado en global-setup solo para las pruebas. */
export const STAFF = { email: "barbero-e2e@barberia.local", password: "barbero-prueba-1" };
export const ADMIN_STATE = "tests/e2e/.auth/admin.json";

export async function login(page: Page, user: { email: string; password: string }, path = "/login") {
  await page.goto(path);
  await page.getByLabel("Correo electrónico").fill(user.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(user.password);
  const submit = page.getByRole("button", { name: "Entrar al panel" });
  await expect(submit).toBeEnabled();
  await submit.click();
}

/** Deja al barbero de prueba con su contraseña conocida y sin sesiones. */
export function resetStaffUser() {
  sql(`
    update auth.users set encrypted_password = extensions.crypt('${STAFF.password}', extensions.gen_salt('bf')),
      recovery_token = '', recovery_sent_at = null where email = '${STAFF.email}';
    delete from auth.sessions where user_id = (select id from auth.users where email = '${STAFF.email}');`);
}

const MAILPIT = "http://127.0.0.1:54324/api/v1";

/** Espera el correo local más reciente para esa dirección y devuelve su HTML. */
export async function lastEmailTo(address: string): Promise<string> {
  let html = "";
  await expect(async () => {
    const list = await (await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${address}`)}`)).json();
    expect(list.messages.length).toBeGreaterThan(0);
    html = (await (await fetch(`${MAILPIT}/message/${list.messages[0].ID}`)).json()).HTML;
  }).toPass({ timeout: 15_000 });
  return html;
}

export async function clearMailbox() {
  await fetch(`${MAILPIT}/messages`, { method: "DELETE" });
}

export async function countEmailsTo(address: string): Promise<number> {
  return (await (await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${address}`)}`)).json()).messages.length;
}
