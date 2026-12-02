import { z } from "zod";

import { LIMITS, nameBetween, textUpTo } from "@/lib/limits";

export const serviceSchema = z.object({
  name: nameBetween(LIMITS.serviceName, "El nombre es muy corto"),
  description: textUpTo(LIMITS.serviceDescription).default(""),
  price: z.coerce.number({ error: "Escribe el precio" }).int("Sin decimales").min(0, "El precio no puede ser negativo").max(LIMITS.servicePrice),
  durationMin: z.coerce.number({ error: "Escribe la duración" }).int().min(LIMITS.serviceMinutes.min, "Mínimo 5 minutos").max(LIMITS.serviceMinutes.max, "Máximo 8 horas"),
  isActive: z.boolean().default(true),
});
export type ServiceInput = z.input<typeof serviceSchema>;
