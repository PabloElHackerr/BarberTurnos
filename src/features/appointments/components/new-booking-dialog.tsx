"use client";

import { Loader2, Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { callAction } from "@/lib/call-action";
import { formatCurrency, formatDuration } from "@/lib/format";
import { normalizePhone } from "@/lib/phone";

import { createManualBookingAction, type CreatedManualBooking } from "../actions";
import { PrivateLinkResult } from "./private-link-result";
import { SlotPicker } from "./slot-picker";

export type ServiceOption = { id: string; name: string; price: number; duration_min: number; is_active: boolean };

type Props = {
  services: ServiceOption[];
  timeZone: string;
  currency: string;
  today: string;
  shopName: string;
  defaultOpen?: boolean;
  /** Modo controlado (p. ej. desde el calendario al tocar un hueco). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  initialDate?: string;
  initialTime?: string;
  hideTrigger?: boolean;
};

const empty = { serviceId: "", date: "", time: "", fullName: "", phone: "", email: "", internalNotes: "" };

/** Reserva manual (cliente que llama o llega sin cita). */
export function NewBookingDialog({
  services,
  timeZone,
  currency,
  today,
  shopName,
  defaultOpen,
  open: controlledOpen,
  onOpenChange,
  initialDate,
  initialTime,
  hideTrigger,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [internalOpen, setInternalOpen] = useState(Boolean(defaultOpen));
  const open = controlledOpen ?? internalOpen;
  const initialForm = { ...empty, date: initialDate ?? today, time: initialTime ?? "" };
  const [form, setForm] = useState(initialForm);
  // Una hora elegida en el calendario puede no coincidir con un horario libre exacto.
  const [outside, setOutside] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<(CreatedManualBooking & { phone: string }) | null>(null);
  const [isPending, startTransition] = useTransition();
  const active = services.filter((s) => s.is_active);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function setOpen(next: boolean) {
    setInternalOpen(next);
    onOpenChange?.(next);
  }

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      setForm({ ...empty, date: today });
      setOutside(false);
      setError(null);
      setCreated(null);
      if (searchParams.has("nueva")) {
        const params = new URLSearchParams(searchParams);
        params.delete("nueva");
        router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
      }
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.time) {
      setError("Elige la hora de la cita.");
      return;
    }
    startTransition(async () => {
      const result = await callAction(createManualBookingAction({ ...form, allowOutsideHours: outside }));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(`Reserva ${result.data.code} creada`);
      setCreated({ ...result.data, phone: normalizePhone(form.phone) ?? "" });
    });
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      {!hideTrigger && (
        <Button onClick={() => setOpen(true)}>
          <Plus aria-hidden />
          Nueva reserva
        </Button>
      )}
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-x-hidden overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{created ? "Reserva creada" : "Nueva reserva"}</DialogTitle>
          <DialogDescription>
            {created
              ? `Código ${created.code}. Ya aparece en la agenda y bloquea ese horario.`
              : "Para clientes que reservan por teléfono o llegan en persona."}
          </DialogDescription>
        </DialogHeader>

        {created ? (
          <div className="flex min-w-0 flex-col gap-4">
            <PrivateLinkResult
              link={created.privateLink}
              phone={created.phone}
              message={`Hola ${form.fullName.split(" ")[0]}, tu cita en ${shopName} quedó reservada. Aquí puedes verla o cancelarla:`}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => router.push(`/admin/turnos?reserva=${created.id}`)}>
                Ver reserva
              </Button>
              <Button onClick={() => changeOpen(false)}>Listo</Button>
            </div>
          </div>
        ) : active.length === 0 ? (
          <p className="text-sm text-muted-foreground">Primero crea al menos un servicio activo.</p>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-5">
            <Field>
              <FieldLabel htmlFor="nb-service">Servicio</FieldLabel>
              <Select
                value={form.serviceId}
                onValueChange={(v) => {
                  set("serviceId", v);
                  set("time", "");
                }}
              >
                <SelectTrigger id="nb-service" className="h-11 w-full">
                  <SelectValue placeholder="Elige el servicio" />
                </SelectTrigger>
                <SelectContent>
                  {active.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} · {formatDuration(s.duration_min)} · {formatCurrency(s.price, currency)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <SlotPicker
              serviceId={form.serviceId}
              date={form.date}
              time={form.time}
              allowOutsideHours={outside}
              timeZone={timeZone}
              minDate={today}
              onDateChange={(v) => {
                set("date", v);
                set("time", "");
              }}
              onTimeChange={(v) => set("time", v)}
              onAllowOutsideHoursChange={setOutside}
            />

            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="nb-name">Nombre del cliente</FieldLabel>
                <Input id="nb-name" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} required autoComplete="off" className="h-11 text-base" />
              </Field>
              <Field>
                <FieldLabel htmlFor="nb-phone">Celular</FieldLabel>
                <Input id="nb-phone" type="tel" inputMode="tel" placeholder="300 123 4567" value={form.phone} onChange={(e) => set("phone", e.target.value)} required autoComplete="off" className="h-11 text-base" />
              </Field>
              <Field>
                <FieldLabel htmlFor="nb-email">Correo (opcional)</FieldLabel>
                <Input id="nb-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="off" className="h-11 text-base" />
              </Field>
              <Field>
                <FieldLabel htmlFor="nb-notes">Nota interna (opcional)</FieldLabel>
                <Textarea id="nb-notes" value={form.internalNotes} onChange={(e) => set("internalNotes", e.target.value)} maxLength={2000} rows={2} />
              </Field>
            </FieldGroup>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => changeOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="animate-spin" aria-hidden />}
                Crear reserva
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
