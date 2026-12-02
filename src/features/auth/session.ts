import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { routes } from "@/config/site";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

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

/**
 * Contexto del panel: usuario + barbería a la que pertenece + rol.
 * Redirige al login si no hay sesión. Toda página y acción del panel lo usa,
 * además de las políticas RLS de la base de datos.
 */
export const requireAdminContext = cache(async (): Promise<AdminContext> => {
  const user = await getSessionUser();
  if (!user) redirect(routes.login);

  const supabase = await createClient();
  const { data: membership, error } = await supabase
    .from("barbershop_members")
    .select("role, barbershop:barbershops(id, slug, name, timezone, currency, locale)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`No se pudo cargar la barbería: ${error.message}`);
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
  };
});

export function canManage(ctx: AdminContext) {
  return ctx.role === "owner" || ctx.role === "admin";
}
