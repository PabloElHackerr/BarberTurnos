import { z } from "zod";

/** Misma política que Supabase Auth (supabase/config.jsonc). 72 es el máximo que usa bcrypt. */
export const newPasswordSchema = z
  .string()
  .min(10, "Usa al menos 10 caracteres")
  .regex(/[A-Za-z]/, "Incluye al menos una letra")
  .regex(/[0-9]/, "Incluye al menos un número")
  .refine((v) => new TextEncoder().encode(v).length <= 72, "La contraseña es demasiado larga");

export const passwordPairSchema = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Las contraseñas no coinciden", path: ["confirm"] });

/** Token del correo de recuperación ({{ .TokenHash }} de Supabase). */
export const recoveryTokenSchema = z.string().regex(/^(pkce_)?[A-Za-z0-9_-]{20,128}$/);
