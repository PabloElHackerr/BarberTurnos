import { describe, expect, it } from "vitest";

import { appointmentPath, appointmentUrl } from "./links";

const token = "fy5h0DBFSxAO5DDmni5ynXWRBBki_cQKl1bqnIrCcS0";

describe("enlace privado Mi cita", () => {
  it("lleva el token en el fragmento (#), nunca en la ruta ni en la consulta", () => {
    const path = appointmentPath("barberia-el-estilo", token);
    expect(path).toBe(`/reservar/barberia-el-estilo/cita#${token}`);
    const url = new URL(appointmentUrl("https://turnos.co/", "barberia-el-estilo", token));
    expect(url.pathname).not.toContain(token);
    expect(url.search).not.toContain(token);
    expect(url.hash).toBe(`#${token}`);
  });

  it("marca la reserva nueva en la consulta, antes del fragmento", () => {
    expect(appointmentPath("x-y", token, { isNew: true })).toBe(`/reservar/x-y/cita?nueva=1#${token}`);
  });
});
