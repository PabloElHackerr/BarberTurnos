import { describe, expect, it } from "vitest";

import { bookingFormSchema, cancelTokenSchema, createBookingSchema, customerDetailsSchema } from "./schemas";

describe("customerDetailsSchema", () => {
  it("acepta datos válidos y normaliza espacios y correo", () => {
    const r = customerDetailsSchema.parse({
      fullName: "  Andrés   Felipe Gómez ",
      phone: "310 555 0199",
      email: " Andres@Correo.COM ",
    });
    expect(r).toEqual({ fullName: "Andrés Felipe Gómez", phone: "310 555 0199", email: "andres@correo.com" });
  });

  it("el correo es opcional", () => {
    expect(customerDetailsSchema.parse({ fullName: "Laura Restrepo", phone: "3205550142" }).email).toBe("");
  });

  it("rechaza nombre corto, con números, teléfono inválido y correo inválido", () => {
    const r = customerDetailsSchema.safeParse({ fullName: "A1", phone: "123", email: "no-es-correo" });
    expect(r.success).toBe(false);
    const fields = r.error!.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["fullName", "phone", "email"]));
  });
});

describe("createBookingSchema", () => {
  const valid = {
    slug: "barberia-el-estilo",
    serviceId: "8b0f5a4e-3c1d-4f6a-9b2c-1d2e3f4a5b6c",
    startsAt: "2026-12-04T15:00:00.000Z",
    customer: { fullName: "Laura Restrepo", phone: "3205550142" },
    consentVersion: "2026-12-02",
  };

  it("acepta una solicitud válida", () => {
    expect(createBookingSchema.safeParse(valid).success).toBe(true);
  });

  it("rechaza una solicitud sin versión de autorización", () => {
    expect(createBookingSchema.safeParse({ ...valid, consentVersion: undefined }).success).toBe(false);
  });

  it("rechaza slug con caracteres peligrosos o id inválido", () => {
    expect(createBookingSchema.safeParse({ ...valid, slug: "../admin" }).success).toBe(false);
    expect(createBookingSchema.safeParse({ ...valid, serviceId: "1; drop table" }).success).toBe(false);
    expect(createBookingSchema.safeParse({ ...valid, startsAt: "mañana" }).success).toBe(false);
  });
});

describe("cancelTokenSchema", () => {
  it("solo acepta tokens base64url de longitud segura", () => {
    expect(cancelTokenSchema.safeParse("b58SUN7C6iOXIW2MzArNl7l1GrJImg0dgTlwfMZ9DE4").success).toBe(true);
    expect(cancelTokenSchema.safeParse("corto").success).toBe(false);
    expect(cancelTokenSchema.safeParse("a".repeat(43) + "/").success).toBe(false);
  });
});

it("el formulario exige marcar la autorización de datos", () => {
  const form = { fullName: "Laura Restrepo", phone: "3205550142", email: "" };
  expect(bookingFormSchema.safeParse({ ...form, consent: true }).success).toBe(true);
  expect(bookingFormSchema.safeParse({ ...form, consent: false }).success).toBe(false);
  expect(bookingFormSchema.safeParse(form).success).toBe(false);
});
