import { z } from "zod";

export const serviceSchema = z.object({
  name: z.string().trim().min(2, "El nombre es muy corto").max(80, "Máximo 80 caracteres"),
  description: z.string().trim().max(300, "Máximo 300 caracteres").default(""),
  price: z.coerce.number({ error: "Escribe el precio" }).int("Sin decimales").min(0, "El precio no puede ser negativo").max(100_000_000),
  durationMin: z.coerce.number({ error: "Escribe la duración" }).int().min(5, "Mínimo 5 minutos").max(480, "Máximo 8 horas"),
  isActive: z.boolean().default(true),
});
export type ServiceInput = z.input<typeof serviceSchema>;
