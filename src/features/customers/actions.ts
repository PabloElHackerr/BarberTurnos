"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { adminError, invalid, type AdminResult } from "@/features/admin/result";
import { requireAdminContext } from "@/features/auth/session";
import { LIMITS, nameBetween, optionalEmail, textUpTo } from "@/lib/limits";
import { createClient } from "@/lib/supabase/server";

const customerSchema = z.object({
  id: z.uuid(),
  fullName: nameBetween(LIMITS.personName, "Escribe el nombre"),
  email: optionalEmail,
  notes: textUpTo(LIMITS.customerNotes, "Las notas son demasiado largas"),
});

/** Edita nombre, correo y notas. El celular identifica al cliente y no se cambia aquí. */
export async function updateCustomerAction(input: z.input<typeof customerSchema>): Promise<AdminResult> {
  const ctx = await requireAdminContext();
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  const c = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .update({ full_name: c.fullName, email: c.email || null, notes: c.notes || null })
    .eq("id", c.id)
    .eq("barbershop_id", ctx.shop.id)
    .select("id");
  if (error) return adminError(error);
  if (!data?.length) return invalid("No se encontró el cliente.");
  revalidatePath("/admin", "layout");
  return { ok: true, data: undefined };
}
