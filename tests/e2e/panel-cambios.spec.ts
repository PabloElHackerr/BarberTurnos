import { expect, test } from "@playwright/test";

import { ADMIN_STATE, BOOKING_URL, SLUG, futureDay, publicTimes, sql, uniquePhone } from "./helpers";

test.use({ storageState: ADMIN_STATE });

/** Cada dispositivo usa su propio día y sus propios nombres. */
const device = () => test.info().project.name;
const day = (offset = 4) => futureDay(device() === "celular" ? 2 : 3, offset);

/** Reserva ficticia creada como lo haría un cliente. Devuelve su id. */
function seedBooking(name: string, time: string, date = day()) {
  return sql(`select create_public_booking('${SLUG}', (select id from services where name = 'Corte tradicional'),
    '${date} ${time}'::timestamp at time zone 'America/Bogota', '${name}', '+57${uniquePhone()}') ->> 'id'`);
}

test("reprogramar desde la ficha: cambia servicio y hora, libera la anterior y queda en el historial", async ({ page }) => {
  const id = seedBooking(`Mover ${device()}`, "09:00");
  await page.goto(`/admin/turnos?estado=all&reserva=${id}`);
  await page.getByRole("button", { name: "Reprogramar" }).click();
  await page.getByLabel("Servicio").click();
  await page.getByRole("option", { name: /Corte y barba/ }).click();
  await page.getByRole("button", { name: /^11:00/ }).click();
  await page.getByRole("button", { name: "Guardar cambio" }).click();
  await expect(page.getByRole("dialog").getByText(/11:00 a\.\s?m\.\s*–\s*12:00/)).toBeVisible();
  expect(sql(`select service_name || ' ' || price::int || ' ' || duration_min from bookings where id = '${id}'`)).toBe("Corte y barba 40000 60");
  expect(publicTimes(day())).toContain("09:00");
  for (const t of ["10:45", "11:00", "11:30"]) expect(publicTimes(day())).not.toContain(t);
  expect(sql(`select count(*) from booking_events where booking_id = '${id}' and event_type = 'rescheduled'`)).toBe("1");
});

test("reprogramar a una hora que otro acaba de tomar: avisa y la cita no se mueve", async ({ page }) => {
  const id = seedBooking(`Tarde ${device()}`, "15:00");
  await page.goto(`/admin/turnos?estado=all&reserva=${id}`);
  await page.getByRole("button", { name: "Reprogramar" }).click();
  const target = page.getByRole("button", { name: /^4:00 p/ });
  await target.click();
  seedBooking(`Gana ${device()}`, "16:00");
  await page.getByRole("button", { name: "Guardar cambio" }).click();
  await expect(page.getByText("Ese horario ya está ocupado o fuera del horario de atención.")).toBeVisible();
  expect(sql(`select to_char(starts_at at time zone 'America/Bogota', 'HH24:MI') from bookings where id = '${id}'`)).toBe("15:00");
});

test("notas internas y ficha del cliente: se guardan; el nombre de la cita no cambia", async ({ page }) => {
  const name = `Ficha Original ${device()}`;
  const id = seedBooking(name, "17:00");
  await page.goto(`/admin/turnos?estado=all&reserva=${id}`);
  await page.getByRole("textbox", { name: "Nota interna" }).fill("Prefiere tijera");
  await page.getByRole("button", { name: /Guardar nota/ }).click();
  await expect.poll(() => sql(`select internal_notes from bookings where id = '${id}'`)).toBe("Prefiere tijera");

  const customer = sql(`select customer_id from bookings where id = '${id}'`);
  await page.goto(`/admin/clientes?cliente=${customer}`);
  await page.getByLabel("Nombre").fill(`Ficha Corregida ${device()}`);
  await page.getByLabel("Correo").fill("corregida@ejemplo.test");
  await page.getByRole("button", { name: /^Guardar/ }).click();
  await expect.poll(() => sql(`select full_name || '|' || email from customers where id = '${customer}'`)).toBe(`Ficha Corregida ${device()}|corregida@ejemplo.test`);
  expect(sql(`select customer_name from bookings where id = '${id}'`)).toBe(name);
});

test("servicios: crear, editar y eliminar se reflejan en la página pública; las citas hechas no cambian", async ({ page }) => {
  const name = `Servicio ${device()}`;
  await page.goto("/admin/servicios");
  await page.getByRole("button", { name: "Nuevo servicio" }).click();
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Precio (COP)").fill("18000");
  await page.getByLabel("Duración (min)").fill("45");
  await page.getByRole("button", { name: "Crear servicio" }).click();
  await expect(page.getByText("Servicio creado")).toBeVisible();
  await page.goto(BOOKING_URL);
  await expect(page.getByRole("button", { name: new RegExp(`${name}.*18\\.000`, "s") })).toBeVisible();
  expect(publicTimes(day(2), name).at(-1)).toBe("18:15");

  await page.goto("/admin/servicios");
  await page.getByRole("button", { name: `Editar ${name}` }).click();
  await page.getByLabel("Precio (COP)").fill("20000");
  await page.getByLabel("Duración (min)").fill("20");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Servicio actualizado")).toBeVisible();
  expect(sql(`select price::int || ' ' || duration_min from services where name = '${name}'`)).toBe("20000 20");

  await page.getByRole("button", { name: `Eliminar ${name}` }).click();
  await page.getByRole("button", { name: "Eliminar servicio" }).click();
  await expect(page.getByText(`${name} eliminado`)).toBeVisible();
  await page.goto(BOOKING_URL);
  await expect(page.getByRole("button", { name: /Corte tradicional/ }).first()).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);
});

test("configuración: las reglas y los datos guardados se aplican en la página pública", async ({ page }) => {
  const before = sql(`select json_build_object('b', buffer_min, 'a', allow_customer_cancellation, 'd', coalesce(description, '')) from barbershops where slug = '${SLUG}'`);
  try {
    await page.goto("/admin/configuracion");
    await page.getByLabel("Margen después de cada cita").click();
    await page.getByRole("option", { name: "15 min" }).click();
    await page.getByLabel("Permitir cancelar desde el enlace privado").uncheck();
    await page.getByRole("button", { name: "Guardar reglas" }).click();
    await expect(page.getByText("Reglas de reserva guardadas")).toBeVisible();
    expect(sql(`select buffer_min || ' ' || allow_customer_cancellation from barbershops where slug = '${SLUG}'`)).toBe("15 false");

    await page.getByLabel("Descripción").fill(`Descripción ${device()}`);
    await page.getByRole("button", { name: "Guardar datos" }).click();
    await expect(page.getByText("Datos de la barbería guardados")).toBeVisible();
    await page.goto(BOOKING_URL);
    await expect(page.getByText(`Descripción ${device()}`)).toBeVisible();
  } finally {
    const b = JSON.parse(before);
    sql(`update barbershops set buffer_min = ${b.b}, allow_customer_cancellation = ${b.a}, description = '${b.d}' where slug = '${SLUG}'`);
  }
});

test("horario semanal: cerrar un día desde el panel lo quita de la página pública y avisa al volver a abrirlo", async ({ page }) => {
  const friday = day(4);
  const saved = sql("select json_agg(json_build_object('weekday', weekday, 'start_time', start_time, 'end_time', end_time)) from working_hours");
  try {
    await page.goto("/admin/horarios");
    await page.getByRole("switch", { name: /viernes: abierto/i }).uncheck();
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByText("Horario guardado. Los clientes ya ven los cambios.")).toBeVisible();
    expect(publicTimes(friday)).toEqual([]);

    await page.getByRole("switch", { name: /viernes: cerrado/i }).check();
    await page.getByLabel(/viernes, tramo 1: cierre/i).fill("08:00"); // antes de abrir
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByText("La hora de cierre debe ser posterior a la de apertura.")).toBeVisible();
    expect(publicTimes(friday)).toEqual([]);
  } finally {
    sql(`delete from working_hours; insert into working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
      select s.barbershop_id, s.id, h.weekday, h.start_time, h.end_time
      from staff s, json_to_recordset('${saved}') as h(weekday smallint, start_time time, end_time time)`);
  }
});

test("horario semanal: avisa de las citas que quedan fuera y no las cancela", async ({ page }) => {
  const saturday = day(5);
  const id = seedBooking(`Sábado ${device()}`, "10:00", saturday);
  const outside = Number(sql(`select count(*) from bookings where status in ('pending', 'confirmed') and starts_at > now()
    and extract(dow from starts_at at time zone 'America/Bogota') = 6`));
  const saved = sql("select json_agg(json_build_object('weekday', weekday, 'start_time', start_time, 'end_time', end_time)) from working_hours");
  try {
    await page.goto("/admin/horarios");
    await page.getByRole("switch", { name: /sábado: abierto/i }).uncheck();
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByText(new RegExp(`^${outside} (cita ya reservada queda|citas ya reservadas quedan) fuera`))).toBeVisible();
    await expect(page.getByText(/No se cancel(ó|aron): rev/)).toBeVisible();
    expect(sql(`select status from bookings where id = '${id}'`)).toBe("confirmed");
  } finally {
    sql(`delete from working_hours; insert into working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
      select s.barbershop_id, s.id, h.weekday, h.start_time, h.end_time
      from staff s, json_to_recordset('${saved}') as h(weekday smallint, start_time time, end_time time)`);
  }
});

test("identificadores de otra barbería: ni en la dirección ni manipulando la petición", async ({ page }) => {
  const own = seedBooking(`Propia ${device()}`, "18:00");
  const shop = "77777777-7777-4777-8777-777777777777";
  const id = (n: number) => `77777777-7777-4777-8777-77777777770${n}`;
  sql(`insert into barbershops (id, slug, name) values ('${shop}', 'ajena', 'Barbería Ajena');
    insert into staff (id, barbershop_id, display_name) values ('${id(1)}', '${shop}', 'Ajeno');
    insert into services (id, barbershop_id, name, price, duration_min) values ('${id(2)}', '${shop}', 'Corte', 1, 30);
    insert into customers (id, barbershop_id, full_name, phone_e164) values ('${id(3)}', '${shop}', 'Cliente Ajeno', '+573019999999');
    insert into bookings (id, barbershop_id, code, staff_id, service_id, customer_id, starts_at, ends_at, blocked_until, service_name, price, duration_min)
    select '${id(4)}', '${shop}', 'AJENA-001', '${id(1)}', '${id(2)}', '${id(3)}', t, t + interval '30 minutes', t + interval '30 minutes', 'Corte', 1, 30
    from (select date_trunc('hour', now()) + interval '3 days' as t) x`);
  try {
    for (const path of [`/admin/turnos?estado=all&reserva=${id(4)}`, `/admin/clientes?cliente=${id(3)}`]) {
      await page.goto(path);
      await expect(page.getByRole("heading").first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      expect(await page.content()).not.toContain("Cliente Ajeno");
    }
    // El navegador cambia el id justo al enviar la acción del panel.
    let tampered = 0;
    await page.route("**/admin/**", (route) => {
      const body = route.request().method() === "POST" ? route.request().postData() : null;
      if (!body?.includes(own)) return route.fallback();
      tampered++;
      return route.continue({ postData: body.replaceAll(own, id(4)) });
    });
    await page.goto(`/admin/turnos?estado=all&reserva=${own}`);
    await page.getByRole("textbox", { name: "Nota interna" }).fill("Intrusión");
    await page.getByRole("button", { name: /Guardar nota/ }).click();
    await expect(page.getByText("No se encontró la reserva.")).toBeVisible();
    await page.getByRole("button", { name: "Cancelar cita" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar cita" }).click();
    await expect(page.getByText("No tienes permiso para hacer esto.").first()).toBeVisible();
    expect(tampered).toBeGreaterThanOrEqual(2);
    expect(sql(`select status || coalesce(internal_notes, '') from bookings where id = '${id(4)}'`)).toBe("confirmed");
  } finally {
    sql(`delete from bookings where barbershop_id = '${shop}'; delete from barbershops where id = '${shop}'`);
  }
});
