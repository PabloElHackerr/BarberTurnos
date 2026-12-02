"use server";

import { revalidatePath } from "next/cache";

import { adminError, invalid, type AdminResult } from "@/features/admin/result";
import { canManage, requireAdminContext } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

import { serviceSchema, type ServiceInput } from "./schemas";

const forbidden = () => invalid("Solo el dueño o un administrador puede cambiar los servicios.");
const uuid = /^[0-9a-f-]{36}$/i;

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/reservar/[slug]", "page");
}

export async function createServiceAction(input: ServiceInput): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  const s = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_create_service", {
    p_barbershop_id: ctx.shop.id,
    p_name: s.name,
    p_description: s.description,
    p_price: s.price,
    p_duration_min: s.durationMin,
    p_is_active: s.isActive,
  });
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}

/** Cambiar precio o duración no altera las reservas existentes (guardan su propia copia). */
export async function updateServiceAction(id: string, input: ServiceInput): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  if (!uuid.test(id)) return invalid();
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  const s = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .update({
      name: s.name,
      description: s.description || null,
      price: s.price,
      duration_min: s.durationMin,
      is_active: s.isActive,
    })
    .eq("id", id)
    .eq("barbershop_id", ctx.shop.id)
    .is("archived_at", null)
    .select("id");
  if (error) return adminError(error);
  if (!data?.length) return invalid("El servicio no existe.");
  refresh();
  return { ok: true, data: undefined };
}

export async function setServiceActiveAction(id: string, isActive: boolean): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  if (!uuid.test(id)) return invalid();
  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update({ is_active: isActive })
    .eq("id", id)
    .eq("barbershop_id", ctx.shop.id);
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}

/** "Eliminar" = archivar: desaparece del panel y de la página pública, el historial se conserva. */
export async function archiveServiceAction(id: string): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  if (!canManage(ctx)) return forbidden();
  if (!uuid.test(id)) return invalid();
  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update({ archived_at: new Date().toISOString(), is_active: false })
    .eq("id", id)
    .eq("barbershop_id", ctx.shop.id);
  if (error) return adminError(error);
  refresh();
  return { ok: true, data: undefined };
}
