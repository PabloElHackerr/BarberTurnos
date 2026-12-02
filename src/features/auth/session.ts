import "server-only";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { routes } from "@/config/site";
import { serverEnv } from "@/lib/server-env";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import { ACTIVE_SHOP_COOKIE, readActiveShop } from "./active-shop";
import { safeNext } from "./redirect";

export type MemberRole = Database["public"]["Enums"]["member_role"];

export type AdminContext = {
  user: { id: string; email: string | null; name: string | null };
  role: MemberRole;
  shop: {
    id: string;
    slug: string;
    name: string;
    timezone: string;
    currency: string;
    locale: string;
  };
  staffId: string | null;
  /** Todas las barberías del usuario (para el selector). */
  shops: { id: string; name: string }[];
};

/**
 * Usuario autenticado verificado (firma del JWT validada con getClaims).
 * Se memoriza por petición.
 */
export const getSessionUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return {
    id: data.claims.sub,
    email: (data.claims.email as string | undefined) ?? null,
  };
});

/** Login que, al entrar, vuelve a la pantalla donde venció la sesión. */
async function loginPath() {
  const referer = (await headers()).get("referer");
  if (!referer || !URL.canParse(referer)) return routes.login;
  const { pathname, search } = new URL(referer);
  const next = safeNext(pathname + search);
  return next === routes.admin ? routes.login : `${routes.login}?next=${encodeURIComponent(next)}`;
}

/**
 * Contexto del panel: usuario + barbería a la que pertenece + rol.
 * Redirige al login si no hay sesión. Toda página y acción del panel lo usa,
 * además de las políticas RLS de la base de datos.
 */
export const requireAdminContext = cache(async (): Promise<AdminContext> => {
  const user = await getSessionUser();
  if (!user) redirect(await loginPath());

  const supabase = await createClient();
  const { data: memberships, error } = await supabase
    .from("barbershop_members")
    .select("role, barbershop:barbershops(id, slug, name, timezone, currency, locale)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`No se pudo cargar la barbería: ${error.message}`);
  // La elección de la cookie solo vale entre las barberías donde HOY es miembro.
  const active = readActiveShop(
    serverEnv().BOOKING_TICKET_SECRET,
    user.id,
    (await cookies()).get(ACTIVE_SHOP_COOKIE)?.value,
  );
  const membership = memberships.find((m) => m.barbershop?.id === active) ?? memberships.find((m) => m.barbershop);
  if (!membership?.barbershop) redirect("/sin-acceso");

  const [{ data: profile }, { data: staff }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase
      .from("staff")
      .select("id")
      .eq("barbershop_id", membership.barbershop.id)
      .eq("is_active", true)
      .order("sort_order")
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    user: { id: user.id, email: user.email, name: profile?.full_name ?? null },
    role: membership.role,
    shop: membership.barbershop,
    staffId: staff?.id ?? null,
    shops: memberships.flatMap((m) => (m.barbershop ? [{ id: m.barbershop.id, name: m.barbershop.name }] : [])),
  };
});

export function canManage(ctx: AdminContext) {
  return ctx.role === "owner" || ctx.role === "admin";
}
