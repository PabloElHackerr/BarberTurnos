"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { routes } from "@/config/site";
import { createClient } from "@/lib/supabase/server";

import { safeNext } from "./redirect";

const loginSchema = z.object({
  email: z.email("Escribe un correo válido").trim().toLowerCase(),
  password: z.string().min(6, "La contraseña es demasiado corta").max(200),
  next: z.string().optional(),
});

export type LoginState = { error: string | null; email: string };

export async function signInAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  const email = String(formData.get("email") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    // Mensaje genérico: no revela si el correo existe.
    const tooMany = error.status === 429;
    return {
      error: tooMany
        ? "Demasiados intentos. Espera unos minutos e inténtalo de nuevo."
        : "Correo o contraseña incorrectos.",
      email,
    };
  }

  redirect(safeNext(parsed.data.next));
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(routes.login);
}
