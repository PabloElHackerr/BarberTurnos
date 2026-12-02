import { describe, expect, it } from "vitest";

import { safeNext } from "./redirect";

describe("safeNext (redirección tras iniciar sesión)", () => {
  it("permite rutas internas del panel", () => {
    expect(safeNext("/admin")).toBe("/admin");
    expect(safeNext("/admin/turnos")).toBe("/admin/turnos");
    expect(safeNext("/admin/turnos?estado=active&reserva=1-a")).toBe("/admin/turnos?estado=active&reserva=1-a");
    expect(safeNext("/admin/horarios/")).toBe("/admin/horarios/");
  });

  it("rechaza redirecciones abiertas y rutas fuera del panel", () => {
    for (const bad of ["https://malo.com", "//malo.com", "/admin/../reservar", "/adminx", "/admin//malo.com", "/login", "", null, undefined, "/admin?x=https://malo.com", "/admin\\malo"]) {
      expect(safeNext(bad)).toBe("/admin");
    }
  });
});
