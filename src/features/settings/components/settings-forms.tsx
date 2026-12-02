"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { callAction } from "@/lib/call-action";
import { formatMinutesSpan } from "@/lib/format";
import { formatPhone } from "@/lib/phone";

import { saveBookingPolicyAction, saveShopProfileAction } from "../actions";
import type { ShopSettings } from "../queries";

function useSave() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  function save(fn: () => Promise<{ ok: boolean; error?: string }>, success: string) {
    setError(null);
    startTransition(async () => {
      const result = await callAction(fn());
      if (!result.ok) {
        setError(result.error ?? "No se pudo guardar.");
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }
  return { error, isPending, save };
}

function MinutesSelect({
  id,
  value,
  onChange,
  options,
  zeroLabel = "Sin mínimo",
}: {
  id: string;
  value: number;
  onChange: (v: number) => void;
  options: number[];
  zeroLabel?: string;
}) {
  const all = options.includes(value) ? options : [...options, value].sort((a, b) => a - b);
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger id={id} className="h-10 w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {all.map((m) => (
          <SelectItem key={m} value={String(m)}>
            {m === 0 ? zeroLabel : formatMinutesSpan(m)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ShopProfileForm({ settings }: { settings: ShopSettings }) {
  const [form, setForm] = useState({
    name: settings.name,
    description: settings.description ?? "",
    address: settings.address ?? "",
    city: settings.city ?? "",
    phone: settings.phone ? formatPhone(settings.phone) : "",
    whatsappPhone: settings.whatsapp_phone ? formatPhone(settings.whatsapp_phone) : "",
    email: settings.email ?? "",
    instagramUrl: settings.instagram_url ?? "",
  });
  const { error, isPending, save } = useSave();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(() => saveShopProfileAction(form), "Datos de la barbería guardados");
      }}
      className="flex flex-col gap-5 rounded-xl border bg-card/50 p-4 sm:p-6"
    >
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="sp-name">Nombre</FieldLabel>
          <Input id="sp-name" value={form.name} onChange={set("name")} required maxLength={120} className="h-10" />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="sp-desc">Descripción</FieldLabel>
          <Textarea id="sp-desc" value={form.description} onChange={set("description")} maxLength={500} rows={2} />
        </Field>
        <Field>
          <FieldLabel htmlFor="sp-address">Dirección</FieldLabel>
          <Input id="sp-address" value={form.address} onChange={set("address")} maxLength={200} className="h-10" />
        </Field>
        <Field>
          <FieldLabel htmlFor="sp-city">Ciudad</FieldLabel>
          <Input id="sp-city" value={form.city} onChange={set("city")} maxLength={80} className="h-10" />
        </Field>
        <Field>
          <FieldLabel htmlFor="sp-phone">Teléfono</FieldLabel>
          <Input id="sp-phone" type="tel" value={form.phone} onChange={set("phone")} className="h-10" />
        </Field>
        <Field>
          <FieldLabel htmlFor="sp-wa">WhatsApp</FieldLabel>
          <Input id="sp-wa" type="tel" value={form.whatsappPhone} onChange={set("whatsappPhone")} className="h-10" />
        </Field>
        <Field>
          <FieldLabel htmlFor="sp-email">Correo</FieldLabel>
          <Input id="sp-email" type="email" value={form.email} onChange={set("email")} className="h-10" />
        </Field>
        <Field>
          <FieldLabel htmlFor="sp-ig">Instagram</FieldLabel>
          <Input id="sp-ig" type="url" placeholder="https://instagram.com/tu_barberia" value={form.instagramUrl} onChange={set("instagramUrl")} className="h-10" />
        </Field>
      </FieldGroup>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="self-end" disabled={isPending}>
        {isPending && <Loader2 className="animate-spin" aria-hidden />}
        Guardar datos
      </Button>
    </form>
  );
}

export function BookingPolicyForm({ settings }: { settings: ShopSettings }) {
  const [form, setForm] = useState({
    slotIntervalMin: settings.slot_interval_min,
    minNoticeMin: settings.min_notice_min,
    maxDaysAhead: settings.max_days_ahead,
    bufferMin: settings.buffer_min,
    maxActiveBookingsPerPhone: settings.max_active_bookings_per_phone,
    maxBookingsPerIpHour: settings.max_bookings_per_ip_hour,
    autoConfirm: settings.auto_confirm,
    allowCustomerCancellation: settings.allow_customer_cancellation,
    cancellationMinNoticeMin: settings.cancellation_min_notice_min,
  });
  const { error, isPending, save } = useSave();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(() => saveBookingPolicyAction(form), "Reglas de reserva guardadas");
      }}
      className="flex flex-col gap-6 rounded-xl border bg-card/50 p-4 sm:p-6"
    >
      <FieldGroup className="grid gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="bp-interval">Mostrar horarios cada</FieldLabel>
          <Select value={String(form.slotIntervalMin)} onValueChange={(v) => setForm({ ...form, slotIntervalMin: Number(v) })}>
            <SelectTrigger id="bp-interval" className="h-10 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[5, 10, 15, 20, 30, 60].map((m) => (
                <SelectItem key={m} value={String(m)}>
                  {formatMinutesSpan(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="bp-buffer">Margen después de cada cita</FieldLabel>
          <MinutesSelect id="bp-buffer" value={form.bufferMin} onChange={(v) => setForm({ ...form, bufferMin: v })} options={[0, 5, 10, 15, 20, 30]} zeroLabel="Sin margen" />
          <FieldDescription>Tiempo para limpiar y preparar el puesto.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="bp-notice">Antelación mínima para reservar</FieldLabel>
          <MinutesSelect id="bp-notice" value={form.minNoticeMin} onChange={(v) => setForm({ ...form, minNoticeMin: v })} options={[0, 30, 60, 120, 180, 360, 720, 1440]} />
        </Field>
        <Field>
          <FieldLabel htmlFor="bp-days">Se puede reservar hasta (días)</FieldLabel>
          <Input id="bp-days" type="number" min={1} max={365} value={form.maxDaysAhead} onChange={(e) => setForm({ ...form, maxDaysAhead: Number(e.target.value) })} className="h-10" />
        </Field>
        <Field>
          <FieldLabel htmlFor="bp-max">Citas activas por celular</FieldLabel>
          <Input id="bp-max" type="number" min={1} max={50} value={form.maxActiveBookingsPerPhone} onChange={(e) => setForm({ ...form, maxActiveBookingsPerPhone: Number(e.target.value) })} className="h-10" />
          <FieldDescription>Evita que una sola persona acapare la agenda.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="bp-ip">Reservas por hora desde la misma conexión</FieldLabel>
          <Input id="bp-ip" type="number" min={1} max={1000} value={form.maxBookingsPerIpHour} onChange={(e) => setForm({ ...form, maxBookingsPerIpHour: Number(e.target.value) })} className="h-10" />
          <FieldDescription>Frena el abuso. Súbelo si muchos clientes reservan desde el wifi del local.</FieldDescription>
        </Field>
        <Field orientation="horizontal" className="sm:self-center">
          <Switch id="bp-auto" checked={form.autoConfirm} onCheckedChange={(v) => setForm({ ...form, autoConfirm: v })} />
          <div className="flex flex-col gap-0.5">
            <FieldLabel htmlFor="bp-auto">Confirmar reservas automáticamente</FieldLabel>
            <FieldDescription>Si lo desactivas, quedan pendientes hasta que las confirmes.</FieldDescription>
          </div>
        </Field>
      </FieldGroup>

      <div className="flex flex-col gap-4 border-t pt-5">
        <h3 className="font-medium">Cancelación por parte del cliente</h3>
        <Field orientation="horizontal">
          <Switch id="bp-cancel" checked={form.allowCustomerCancellation} onCheckedChange={(v) => setForm({ ...form, allowCustomerCancellation: v })} />
          <div className="flex flex-col gap-0.5">
            <FieldLabel htmlFor="bp-cancel">Permitir cancelar desde el enlace privado</FieldLabel>
            <FieldDescription>Al cancelar, el horario queda libre para otros clientes.</FieldDescription>
          </div>
        </Field>
        {form.allowCustomerCancellation && (
          <Field className="sm:max-w-xs">
            <FieldLabel htmlFor="bp-cancel-notice">Hasta cuánto antes de la cita</FieldLabel>
            <MinutesSelect
              id="bp-cancel-notice"
              value={form.cancellationMinNoticeMin}
              onChange={(v) => setForm({ ...form, cancellationMinNoticeMin: v })}
              options={[0, 30, 60, 120, 180, 360, 720, 1440, 2880]}
              zeroLabel="Hasta la hora de la cita"
            />
          </Field>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="self-end" disabled={isPending}>
        {isPending && <Loader2 className="animate-spin" aria-hidden />}
        Guardar reglas
      </Button>
    </form>
  );
}
