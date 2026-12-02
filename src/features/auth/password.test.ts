import { expect, it } from "vitest";

import { newPasswordSchema, passwordPairSchema, recoveryTokenSchema } from "./password";

it.each([
  ["corta1", false],
  ["sololetrasaqui", false],
  ["1234567890", false],
  ["barberia2026", true],
  [`a1${"x".repeat(70)}`, true],
  [`a1${"x".repeat(71)}`, false],
  [`a1${"ñ".repeat(36)}`, false], // 74 bytes
])("política de contraseña: %s → %s", (value, ok) => {
  expect(newPasswordSchema.safeParse(value).success).toBe(ok);
});

it("las dos contraseñas deben coincidir", () => {
  expect(passwordPairSchema.safeParse({ password: "barberia2026", confirm: "barberia2027" }).success).toBe(false);
});

it("formato del token de recuperación", () => {
  expect(recoveryTokenSchema.safeParse(`pkce_${"a".repeat(56)}`).success).toBe(true);
  expect(recoveryTokenSchema.safeParse("<script>").success).toBe(false);
  expect(recoveryTokenSchema.safeParse("").success).toBe(false);
});
