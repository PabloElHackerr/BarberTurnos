"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { routes } from "@/config/site";
import { serverEnv } from "@/lib/server-env";
import { createClient } from "@/lib/supabase/server";

import { ACTIVE_SHOP_COOKIE, signActiveShop } from "./active-shop";
import { passwordPairSchema, recoveryTokenSchema } from "./password";
import { safeNext } from "./redirect";
import { getSessionUser, requireAdminContext } from "./session";

const CAPTCHA_ERROR = "No pudimos comprobar que eres una persona. Inténtalo de nuevo.";
const TOO_MANY = "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
const UNAVAILABLE = "El servicio no está disponible en este momento. Intenta en unos minutos.";

const loginSchema = z.object({
  email: z.email("Escribe un correo válido").trim().toLowerCase(),
  password: z.string().min(1, "Escribe tu contraseña").max(200),
  captchaToken: z.string().min(1, CAPTCHA_ERROR).max(2048),
  next: z.string().optional(),
});

export type LoginState = { error: string | null; email: string };

type AuthFailure = { status?: number; code?: string };

/** Errores que no dependen de las credenciales: se pueden explicar sin revelar nada. */
function serviceError(error: AuthFailure): string | null {
  if (error.status === 429) return TOO_MANY;
  if (error.code === "captcha_failed") return CAPTCHA_ERROR;
  if (!error.status || error.status >= 500) return UNAVAILABLE;
  return null;
}

/** El captcha lo valida Supabase Auth, así que tampoco se puede saltar llamando a su API. */
export async function signInAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    captchaToken: formData.get("captchaToken") ?? "",
    next: formData.get("next") ?? undefined,
  });
  const email = String(formData.get("email") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { captchaToken: parsed.data.captchaToken },
  });

  // Mensaje genérico: no revela si el correo existe.
  if (error) return { error: serviceError(error) ?? "Correo o contraseña incorrectos.", email };

  redirect(safeNext(parsed.data.next));
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(routes.login);
}

/** Cambia la barbería activa. Solo entre las que el usuario es miembro. */
export async function switchShopAction(formData: FormData) {
  const ctx = await requireAdminContext();
  const shop = ctx.shops.find((s) => s.id === formData.get("shopId"));
  if (shop) {
    (await cookies()).set(ACTIVE_SHOP_COOKIE, signActiveShop(serverEnv().BOOKING_TICKET_SECRET, ctx.user.id, shop.id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  redirect(routes.admin);
}

export type RecoveryState = { error: string | null; sent: boolean };

/** Pide el correo de recuperación. La respuesta es la misma exista o no la cuenta. */
export async function requestRecoveryAction(_prev: RecoveryState, formData: FormData): Promise<RecoveryState> {
  const parsed = loginSchema
    .pick({ email: true, captchaToken: true })
    .safeParse({ email: formData.get("email"), captchaToken: formData.get("captchaToken") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message, sent: false };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    captchaToken: parsed.data.captchaToken,
  });
  // 429 solo ocurre con cuentas reales (espera entre correos): mostrarlo revelaría que existe.
  const message = error && error.status !== 429 ? serviceError(error) : null;
  return message ? { error: message, sent: false } : { error: null, sent: true };
}

export type PasswordState = { error: string | null; done?: boolean };

/** Canjea el enlace del correo y guarda la contraseña en un solo paso. */
export async function resetPasswordAction(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const pair = passwordPairSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!pair.success) return { error: pair.error.issues[0].message };

  const expired = "El enlace no es válido o ya venció. Solicita uno nuevo.";
  const token = recoveryTokenSchema.safeParse(formData.get("token"));
  if (!token.success) return { error: expired };

  const supabase = await createClient();
  const { error: tokenError } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: token.data });
  if (tokenError) return { error: serviceError(tokenError) ?? expired };

  const { error } = await supabase.auth.updateUser({ password: pair.data.password });
  // Si escribió la que ya tenía, el resultado es el que quería.
  if (error && error.code !== "same_password") {
    await supabase.auth.signOut({ scope: "local" });
    return { error: "No se pudo guardar la contraseña. Solicita un enlace nuevo." };
  }
  // Cierra TODAS las sesiones. También esta: en una sesión abierta con un enlace de
  // recuperación, Supabase permite cambiar la contraseña sin pedir la actual.
  await supabase.auth.signOut({ scope: "global" });
  redirect(`${routes.login}?restablecida=1`);
}

/** Cambio desde el panel: Supabase Auth exige y comprueba la contraseña actual. */
export async function changePasswordAction(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  if (!(await getSessionUser())) redirect(routes.login);
  const current = z.string().min(1).max(200).safeParse(formData.get("current"));
  if (!current.success) return { error: "Escribe tu contraseña actual" };
  const pair = passwordPairSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!pair.success) return { error: pair.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: pair.data.password,
    current_password: current.data,
  });
  if (error) {
    if (error.code === "same_password") return { error: "La contraseña nueva debe ser distinta de la actual." };
    if (error.code === "weak_password") return { error: "Elige una contraseña más segura." };
    return { error: serviceError(error) ?? "La contraseña actual no es correcta." };
  }
  await supabase.auth.signOut({ scope: "others" });
  return { error: null, done: true };
}
