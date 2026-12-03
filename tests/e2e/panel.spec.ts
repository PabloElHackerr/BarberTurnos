import { expect, test, type Page } from "@playwright/test";

import { ADMIN_STATE, BOOKING_URL, SLUG, STAFF, futureDay, login, publicTimes, resetStaffUser, sql, uniquePhone } from "./helpers";

test.use({ storageState: ADMIN_STATE });

/** Cada dispositivo usa su propia semana para no compartir horas. */
const week = () => (test.info().project.name === "celular" ? 2 : 3);

async function calendarOn(page: Page, date: string) {
  await page.goto("/admin/calendario");
  // Vista de día en ambos dispositivos, avanzando hasta la fecha.
  await page.getByRole("button", { name: "Día", exact: true }).click();
  const target = page.locator(`.fc-timegrid-col[data-date="${date}"]`);
  for (let i = 0; i < 40 && !(await target.count()); i++) await page.locator(".fc-next-button").click();
  await expect(target).toBeVisible();
}

test("reserva manual → aparece en el calendario → cancelarla libera la hora al público", async ({ page }) => {
  const date = futureDay(week());
  const name = `Manual ${test.info().project.name}`;
  expect(publicTimes(date)).toContain("09:00");

  await page.goto("/admin/turnos?nueva=1");
  await page.getByLabel("Servicio").click();
  await page.getByRole("option", { name: /Corte tradicional/ }).click();
  await page.getByLabel("Fecha").fill(date);
  await page.getByRole("button", { name: /^9:00/ }).click();
  await page.getByLabel("Nombre del cliente").fill(name);
  await page.getByLabel("Celular", { exact: true }).fill(uniquePhone());
  await page.getByRole("button", { name: "Crear reserva" }).click();
  await expect(page.getByRole("heading", { name: "Reserva creada" })).toBeVisible();
  expect(publicTimes(date)).not.toContain("09:00");

  await calendarOn(page, date);
  await page.locator(".fc-event", { hasText: name }).click();
  await page.getByRole("button", { name: "Cancelar cita" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar cita" }).click();
  await expect(page.getByText("Cita marcada como cancelada")).toBeVisible();
  expect(publicTimes(date)).toContain("09:00");
});

test("un bloqueo y un festivo ocultan horas, y el calendario abierto se actualiza solo", async ({ page, context }) => {
  const blockDay = futureDay(week(), 1);
  const special = futureDay(week(), 2);

  const calendar = await context.newPage();
  await calendarOn(calendar, blockDay);
  await calendar.waitForTimeout(2000); // deja que el canal de tiempo real termine de conectarse

  await page.goto("/admin/horarios?tab=bloqueos");
  await page.getByLabel("Fecha").fill(blockDay);
  await page.getByLabel("De", { exact: true }).fill("10:00");
  await page.getByLabel("A", { exact: true }).fill("12:00");
  await page.getByLabel(/Motivo/).fill("Diligencia");
  await page.getByRole("button", { name: "Bloquear", exact: true }).click();
  await expect(calendar.getByText("No disponible: Diligencia")).toBeVisible();
  expect(publicTimes(blockDay)).not.toContain("10:00");
  expect(publicTimes(blockDay)).toContain("09:30");

  await page.getByRole("button", { name: "Eliminar bloqueo" }).click();
  await expect(calendar.getByText("No disponible: Diligencia")).toHaveCount(0);
  expect(publicTimes(blockDay)).toContain("10:00");

  // Horario especial: de 10 a 12.
  await calendar.locator(".fc-next-button").click();
  await page.goto("/admin/horarios?tab=especiales");
  await page.getByLabel("Fecha").fill(special);
  await page.getByRole("switch", { name: /Cerrado todo el día/ }).uncheck();
  await page.getByLabel("Abre").fill("10:00");
  await page.getByLabel("Cierra").fill("12:00");
  await page.getByRole("button", { name: "Guardar día especial" }).click();
  await expect(calendar.getByText("Horario especial")).toBeVisible();
  expect(publicTimes(special)[0]).toBe("10:00");
  expect(publicTimes(special).at(-1)).toBe("11:30");

  // Cerrado todo el día.
  await page.reload();
  await page.getByLabel("Fecha").fill(special);
  const closed = page.getByRole("switch", { name: /Cerrado todo el día/ });
  if (!(await closed.isChecked())) await closed.check();
  await page.getByRole("button", { name: "Guardar día especial" }).click();
  await expect(calendar.getByText(/^Cerrado/)).toBeVisible();
  expect(publicTimes(special)).toEqual([]);

  await page.getByRole("button", { name: "Eliminar día especial" }).click();
  await expect(calendar.getByText(/^Cerrado/)).toHaveCount(0);
  expect(publicTimes(special)).toContain("09:00");
});

test("con red lenta no se puede escribir antes de tiempo: se guarda la fecha que se ve", async ({ page }) => {
  await page.route("**/_next/static/**/*.js", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  const date = futureDay(week(), 5);
  await page.goto("/admin/horarios?tab=bloqueos", { waitUntil: "commit" });
  await expect(page.getByLabel("Fecha")).toBeDisabled();
  await page.getByLabel("Fecha").fill(date); // espera a que se habilite
  await page.getByLabel(/Motivo/).fill("Red lenta");
  await expect(page.getByLabel("Fecha")).toHaveValue(date);
  await page.getByRole("button", { name: "Bloquear", exact: true }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Red lenta" });
  await expect(row).toBeVisible();
  expect(sql(`select (starts_at at time zone 'America/Bogota')::date from time_blocks where reason = 'Red lenta'`)).toBe(date);
  await row.getByRole("button", { name: "Eliminar bloqueo" }).click();
  await expect(row).toHaveCount(0);
});

test("desactivar un servicio lo oculta en la página pública", async ({ page }) => {
  await page.goto("/admin/servicios");
  const toggle = page.getByRole("switch", { name: /^Cejas/ });
  await toggle.click();
  await expect(page.getByRole("switch", { name: "Cejas: inactivo" })).toBeVisible();
  await page.goto(BOOKING_URL);
  await expect(page.getByRole("button", { name: /Corte tradicional/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Cejas/ })).toHaveCount(0);

  await page.goto("/admin/servicios");
  await page.getByRole("switch", { name: /^Cejas/ }).click();
  await expect(page.getByRole("switch", { name: "Cejas: activo" })).toBeVisible();
  await page.goto(BOOKING_URL);
  await expect(page.getByRole("button", { name: /Cejas/ })).toBeVisible();
});

test("citas por cerrar: marcarlas como atendidas suma a los ingresos", async ({ page }) => {
  const name = `Pasada ${test.info().project.name}`;
  // Se prepara directamente en la base para controlar la hora y el precio.
  // Hace unos minutos y con un precio reconocible, dentro del mes actual.
  sql(`
    with c as (
      insert into customers (barbershop_id, full_name, phone_e164)
      select id, '${name}', '+57${uniquePhone()}' from barbershops where slug = '${SLUG}' returning id, barbershop_id
    )
    insert into bookings (barbershop_id, code, staff_id, service_id, customer_id, starts_at, ends_at, blocked_until,
                          service_name, price, duration_min, status, confirmed_at)
    select c.barbershop_id, private.generate_booking_code(), st.id, v.id, c.id, t.s, t.s + interval '5 minutes',
           t.s + interval '5 minutes', 'Corte tradicional', 12345, 5, 'confirmed', now()
    from c join staff st on st.barbershop_id = c.barbershop_id
    join services v on v.barbershop_id = c.barbershop_id and v.name = 'Corte tradicional',
    lateral (select date_trunc('minute', now()) - interval '10 minutes' as s) t
    where not exists (select 1 from bookings b where b.staff_id = st.id and b.status = 'confirmed' and b.starts_at = t.s)`);
  const revenue = () => Number(sql(`select coalesce(sum(price), 0) from bookings where status = 'completed'`));
  const before = revenue();

  await page.goto("/admin/turnos?estado=unclosed");
  await expect(page.getByText(name).locator("visible=true").first()).toBeVisible();

  await page.goto("/admin");
  const row = page.getByRole("listitem").filter({ hasText: name });
  await row.getByRole("button", { name: "Atendida" }).click();
  await expect(page.getByText("Cita marcada como atendida")).toBeVisible();
  await expect(row.getByRole("button", { name: "Atendida" })).toHaveCount(0);
  expect(revenue()).toBe(before + 12345);
  await expect(page.getByText(/12\.345|24\.690/).first()).toBeVisible();
});

test("sesión vencida en mitad de una acción: login y vuelta a la misma pantalla", async ({ page, context }) => {
  resetStaffUser();
  await context.clearCookies();
  await login(page, STAFF);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/horarios?tab=bloqueos");
  await page.getByLabel("Fecha").fill(futureDay(week(), 3));
  await context.clearCookies();
  await page.getByRole("button", { name: "Bloquear", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Correo electrónico").fill(STAFF.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(STAFF.password);
  const submit = page.getByRole("button", { name: "Entrar al panel" });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page).toHaveURL(/\/admin\/horarios\?tab=bloqueos/);
});

test("sin conexión: avisa, no pierde lo escrito y permite reintentar", async ({ page, context }) => {
  await page.goto("/admin/horarios?tab=bloqueos");
  await page.getByLabel("Fecha").fill(futureDay(week(), 4));
  await page.getByLabel(/Motivo/).fill("Sin red");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Bloquear", exact: true }).click();
  await expect(page.getByText(/No pudimos conectar con el servidor/)).toBeVisible();
  await expect(page.getByLabel(/Motivo/)).toHaveValue("Sin red");
  await context.setOffline(false);
  await page.getByRole("button", { name: "Bloquear", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Sin red" })).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: "Sin red" }).getByRole("button", { name: "Eliminar bloqueo" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Sin red" })).toHaveCount(0);
});

test("el barbero no ve ni abre las secciones del dueño", async ({ page, context }) => {
  resetStaffUser();
  await context.clearCookies();
  await login(page, STAFF);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("link", { name: "Servicios" })).toHaveCount(0);
  for (const path of ["/admin/servicios", "/admin/configuracion"]) {
    const response = await page.goto(path);
    expect(await response!.text()).not.toMatch(/Nuevo servicio|Guardar reglas|Guardar datos/);
    // La redirección llega por streaming: sin esperarla, cancelaría la siguiente navegación.
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: /Nuevo servicio|Guardar/ })).toHaveCount(0);
  }
});

test("quien pertenece a dos barberías puede cambiar, y pierde el acceso si lo retiran", async ({ page }) => {
  const id = "99999999-9999-4999-8999-999999999999";
  sql(`insert into barbershops (id, slug, name) values ('${id}', 'segunda-sede', 'Segunda Sede') on conflict do nothing;
       insert into barbershop_members (barbershop_id, user_id, role)
       select '${id}', id, 'owner' from auth.users where email = 'admin@barberia.local' on conflict do nothing`);
  try {
    await page.goto("/admin");
    await page.getByRole("button", { name: "Menú de usuario" }).click();
    await page.getByRole("menuitem", { name: "Cambiar a Segunda Sede" }).click();
    await expect(page.getByRole("banner").or(page.getByRole("complementary")).getByText("Segunda Sede").locator("visible=true").first()).toBeVisible();
    await page.goto("/admin/clientes");
    await expect(page.getByText("0 clientes")).toBeVisible();

    sql(`delete from barbershop_members where barbershop_id = '${id}'`);
    await page.goto("/admin");
    await expect(page.getByText("Barbería El Estilo").locator("visible=true").first()).toBeVisible();
  } finally {
    sql(`delete from barbershops where id = '${id}'`);
  }
});

test("páginas inexistentes: 404 general, del panel y de barbería", async ({ page }) => {
  expect((await page.goto("/no-existe"))?.status()).toBe(404);
  await expect(page.getByText("No encontramos esta página")).toBeVisible();
  expect((await page.goto("/reservar/no-existe"))?.status()).toBe(404);
  await page.goto("/admin/no-existe");
  await expect(page.getByText("Esta sección no existe")).toBeVisible();
  await page.getByRole("link", { name: "Volver al inicio" }).click();
  await expect(page).toHaveURL(/\/admin$/);
});

test("cita manual en el pasado: se registra; reprogramar al pasado se rechaza", async ({ page }) => {
  const name = `Sin cita ${test.info().project.name}`;
  const date = futureDay(week() - 6); // semanas atrás, distinta por dispositivo
  await page.goto("/admin/turnos?nueva=1");
  await page.getByLabel("Servicio").click();
  await page.getByRole("option", { name: /Corte tradicional/ }).click();
  await page.getByLabel("Fecha").fill(date);
  await expect(page.getByText(/Esa fecha ya pasó/)).toBeVisible();
  await page.getByRole("switch", { name: "Fuera del horario" }).check();
  await page.getByLabel("Hora", { exact: true }).fill("10:00");
  await page.getByLabel("Nombre del cliente").fill(name);
  await page.getByLabel("Celular", { exact: true }).fill(uniquePhone());
  await page.getByRole("button", { name: "Crear reserva" }).click();
  await expect(page.getByRole("heading", { name: "Reserva creada" })).toBeVisible();
  const saved = () => sql(`select id || '|' || to_char(starts_at at time zone 'America/Bogota', 'YYYY-MM-DD HH24:MI') from bookings where customer_name = '${name}'`);
  expect(saved()).toContain(`${date} 10:00`);

  // Hoy a medianoche: el formulario lo deja escribir; lo rechaza el servidor.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
  await page.goto(`/admin/turnos?estado=all&reserva=${saved().split("|")[0]}`);
  await page.getByRole("button", { name: "Reprogramar" }).click();
  await page.getByLabel("Fecha", { exact: true }).fill(today);
  await page.getByRole("switch", { name: "Fuera del horario" }).check();
  await page.getByLabel("Hora", { exact: true }).fill("00:00");
  await page.getByRole("button", { name: "Guardar cambio" }).click();
  await expect(page.getByText("No se puede reprogramar una cita a una fecha u hora que ya pasó.")).toBeVisible();
  expect(saved()).toContain(`${date} 10:00`);
});

test("si falla el reemplazo de un festivo, el día sigue cerrado", async ({ page }) => {
  const date = futureDay(week(), 2);
  const cleanup = () => sql(`drop trigger if exists e2e_falla on schedule_overrides; drop function if exists private.e2e_falla();
    delete from schedule_overrides where date = '${date}'`);
  cleanup();
  sql(`insert into schedule_overrides (barbershop_id, date, is_closed, reason) select id, '${date}', true, 'Festivo' from barbershops where slug = '${SLUG}'`);
  // Fallo forzado (solo local) justo al guardar el día nuevo, después de retirar el anterior.
  sql(`create function private.e2e_falla() returns trigger language plpgsql as $$begin raise exception 'fallo de prueba'; end$$;
       create trigger e2e_falla before insert on schedule_overrides for each row execute function private.e2e_falla()`);
  try {
    await page.goto("/admin/horarios?tab=especiales");
    await page.getByLabel("Fecha").fill(date);
    await page.getByRole("switch", { name: /Cerrado todo el día/ }).uncheck();
    await page.getByLabel("Abre").fill("10:00");
    await page.getByLabel("Cierra").fill("12:00");
    await page.getByRole("button", { name: "Guardar día especial" }).click();
    await expect(page.getByText(/No se pudo completar la acción/)).toBeVisible();
    expect(publicTimes(date)).toEqual([]);
  } finally {
    cleanup();
  }
});

test("el panel muestra el nombre de la cita y la ficha, y encuentra por ambos", async ({ page }) => {
  const suffix = test.info().project.name;
  const phone = uniquePhone();
  sql(`insert into customers (barbershop_id, full_name, phone_e164) select id, 'Ficha ${suffix}', '+57${phone}' from barbershops where slug = '${SLUG}';
       select create_public_booking('${SLUG}', (select id from services where name = 'Corte tradicional'),
         ('${futureDay(week(), 3)} 16:00'::timestamp at time zone 'America/Bogota'), 'Reservó ${suffix}', '+57${phone}')`);
  for (const q of [`Ficha ${suffix}`, `Reservó ${suffix}`, phone]) {
    await page.goto(`/admin/turnos?estado=all&q=${encodeURIComponent(q)}`);
    await expect(page.getByText(`Reservó ${suffix}`).locator("visible=true")).toHaveCount(1);
  }
  await page.goto("/admin/turnos?estado=all&q=No+existe+nadie");
  await expect(page.getByText("No hay reservas con estos filtros.")).toBeVisible();
  await page.goto(`/admin/turnos?estado=all&reserva=${sql(`select id from bookings where customer_name = 'Reservó ${suffix}'`)}`);
  await expect(page.getByRole("heading", { name: `Reservó ${suffix}` })).toBeVisible();
  await expect(page.getByRole("dialog").getByText(`Ficha ${suffix}`)).toBeVisible();
});
