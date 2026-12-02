import { describe, expect, it } from "vitest";

import { availableTransitions } from "./status";

describe("acciones según el estado (espejo de la base de datos)", () => {
  it("antes de la hora solo se puede confirmar o cancelar", () => {
    expect(availableTransitions("pending", false)).toEqual(["confirmed", "cancelled"]);
    expect(availableTransitions("confirmed", false)).toEqual(["cancelled"]);
  });

  it("después de la hora se puede marcar atendida o no asistió", () => {
    expect(availableTransitions("confirmed", true)).toEqual(["completed", "no_show", "cancelled"]);
  });

  it("una cita completada o cancelada no admite cambios", () => {
    expect(availableTransitions("completed", true)).toEqual([]);
    expect(availableTransitions("cancelled", true)).toEqual([]);
  });
});
