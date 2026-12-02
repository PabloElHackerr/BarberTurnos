"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { callAction } from "@/lib/call-action";
import { formatInTimeZone, formatTime } from "@/lib/format";
import { utcToZoned } from "@/lib/dates";

import { createBlockAction, deleteBlockAction } from "../actions";
import type { TimeBlock } from "../queries";

function describeBlock(b: TimeBlock, tz: string) {
  const s = utcToZoned(b.starts_at, tz);
  const e = utcToZoned(b.ends_at, tz);
  if (s.hhmm === "00:00" && e.hhmm === "00:00") {
    const lastDay = new Date(new Date(b.ends_at).getTime() - 1).toISOString();
    const first = formatInTimeZone(b.starts_at, "EEE d MMM", tz);
    const last = formatInTimeZone(lastDay, "EEE d MMM", tz);
    return first === last ? `${first} · todo el día` : `${first} al ${last} · todo el día`;
  }
  return `${formatInTimeZone(b.starts_at, "EEE d MMM", tz)} · ${formatTime(b.starts_at, tz)} – ${formatTime(b.ends_at, tz)}`;
}

/** Bloquear horas puntuales (cita médica, diligencia) o días completos (vacaciones). */
export function BlocksPanel({ blocks, timeZone, today }: { blocks: TimeBlock[]; timeZone: string; today: string }) {
  const router = useRouter();
  const [form, setForm] = useState({ date: today, endDate: "", allDay: false, startTime: "14:00", endTime: "16:00", reason: "" });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [deleting, setDeleting] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await callAction(createBlockAction({
        date: form.date,
        endDate: form.allDay && form.endDate ? form.endDate : undefined,
        allDay: form.allDay,
        startTime: form.allDay ? undefined : form.startTime,
        endTime: form.allDay ? undefined : form.endTime,
        reason: form.reason,
      }));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setForm((f) => ({ ...f, reason: "" }));
      if (result.data.overlapping > 0) {
        toast.warning("Horario bloqueado", {
          description: `Ya había ${result.data.overlapping} ${result.data.overlapping === 1 ? "cita" : "citas"} en ese rango. No se cancelaron: revísalas en Turnos.`,
          duration: 10000,
        });
      } else {
        toast.success("Horario bloqueado. Los clientes lo verán como no disponible.");
      }
      router.refresh();
    });
  }

  function remove(id: string) {
    setDeleting(id);
    startTransition(async () => {
      const result = await callAction(deleteBlockAction({ id }));
      setDeleting(null);
      if (!result.ok) toast.error(result.error);
      else {
        toast.success("Bloqueo eliminado: ese horario vuelve a estar disponible.");
        router.refresh();
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form onSubmit={submit} className="flex flex-col gap-4 rounded-xl border bg-card/50 p-4">
        <h3 className="font-medium">Bloquear horario</h3>
        <Field orientation="horizontal">
          <Switch id="block-all-day" checked={form.allDay} onCheckedChange={(v) => setForm({ ...form, allDay: v })} />
          <FieldLabel htmlFor="block-all-day">Todo el día</FieldLabel>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="block-date">{form.allDay ? "Desde" : "Fecha"}</FieldLabel>
            <Input id="block-date" type="date" min={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required className="h-10" />
          </Field>
          {form.allDay && (
            <Field>
              <FieldLabel htmlFor="block-end-date">Hasta (opcional)</FieldLabel>
              <Input id="block-end-date" type="date" min={form.date} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="h-10" />
            </Field>
          )}
          {!form.allDay && (
            <div className="flex items-end gap-2">
              <Field>
                <FieldLabel htmlFor="block-start">De</FieldLabel>
                <Input id="block-start" type="time" step={900} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} required className="h-10" />
              </Field>
              <Field>
                <FieldLabel htmlFor="block-end">A</FieldLabel>
                <Input id="block-end" type="time" step={900} value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} required className="h-10" />
              </Field>
            </div>
          )}
        </div>
        <Field>
          <FieldLabel htmlFor="block-reason">Motivo (solo lo ve el equipo)</FieldLabel>
          <Input id="block-reason" placeholder="Ej.: cita médica" maxLength={200} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="h-10" />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="self-start" disabled={isPending}>
          {isPending && !deleting && <Loader2 className="animate-spin" aria-hidden />}
          Bloquear
        </Button>
      </form>

      <div className="flex flex-col gap-3">
        <h3 className="font-medium">Próximos bloqueos</h3>
        {blocks.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            No tienes horarios bloqueados.
          </p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card/50">
            {blocks.map((b) => (
              <li key={b.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm first-letter:uppercase">{describeBlock(b, timeZone)}</span>
                  {b.reason && <span className="truncate text-xs text-muted-foreground">{b.reason}</span>}
                </span>
                <Button variant="ghost" size="icon" disabled={isPending} onClick={() => remove(b.id)} aria-label="Eliminar bloqueo">
                  {deleting === b.id ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
