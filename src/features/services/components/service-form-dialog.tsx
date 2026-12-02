"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

import { callAction } from "@/lib/call-action";
import { createServiceAction, updateServiceAction } from "../actions";
import type { AdminService } from "../queries";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; service?: AdminService | null };

export function ServiceFormDialog({ open, onOpenChange, service }: Props) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: service?.name ?? "",
    description: service?.description ?? "",
    price: service ? String(service.price) : "",
    durationMin: service ? String(service.duration_min) : "30",
    isActive: service?.is_active ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const input = { ...form, price: form.price.replace(/\D/g, ""), durationMin: form.durationMin };
    startTransition(async () => {
      const result = service ? await callAction(updateServiceAction(service.id, input)) : await callAction(createServiceAction(input));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(service ? "Servicio actualizado" : "Servicio creado");
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{service ? "Editar servicio" : "Nuevo servicio"}</DialogTitle>
          <DialogDescription>
            {service ? "Los cambios no afectan a las reservas ya hechas." : "Aparecerá en tu página de reservas si está activo."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="sv-name">Nombre</FieldLabel>
              <Input id="sv-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={80} className="h-10" />
            </Field>
            <Field>
              <FieldLabel htmlFor="sv-desc">Descripción (opcional)</FieldLabel>
              <Textarea id="sv-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={300} rows={2} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="sv-price">Precio (COP)</FieldLabel>
                <Input id="sv-price" inputMode="numeric" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required placeholder="25000" className="h-10" />
              </Field>
              <Field>
                <FieldLabel htmlFor="sv-duration">Duración (min)</FieldLabel>
                <Input id="sv-duration" type="number" min={5} max={480} step={5} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })} required className="h-10" />
              </Field>
            </div>
            <Field orientation="horizontal">
              <Switch id="sv-active" checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} />
              <div className="flex flex-col gap-0.5">
                <FieldLabel htmlFor="sv-active">Activo</FieldLabel>
                <FieldDescription>Los servicios inactivos no se pueden reservar.</FieldDescription>
              </div>
            </Field>
          </FieldGroup>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" aria-hidden />}
              {service ? "Guardar cambios" : "Crear servicio"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
