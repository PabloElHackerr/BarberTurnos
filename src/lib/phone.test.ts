import { describe, expect, it } from "vitest";

import { formatPhone, normalizePhone, whatsappLink } from "./phone";

describe("normalizePhone", () => {
  it("normaliza celulares colombianos escritos de distintas formas al mismo E.164", () => {
    const variants = ["3001234567", "300 123 4567", "300-123-4567", "+57 300 1234567", "57 3001234567"];
    for (const v of variants) expect(normalizePhone(v)).toBe("+573001234567");
  });

  it("rechaza números inválidos o vacíos", () => {
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone("abc")).toBeNull();
  });

  it("acepta números internacionales con prefijo", () => {
    expect(normalizePhone("+34 612 345 678")).toBe("+34612345678");
  });
});

describe("helpers", () => {
  it("formatea y genera enlaces de WhatsApp", () => {
    expect(formatPhone("+573001234567")).toBe("+57 300 1234567");
    expect(whatsappLink("+573001234567", "Hola")).toBe("https://wa.me/573001234567?text=Hola");
  });
});
