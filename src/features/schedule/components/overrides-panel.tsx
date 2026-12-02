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
import { formatClock } from "@/lib/format";

import { deleteOverrideAction, saveOverrideAction } from "../actions";
import type { ScheduleOverride } from "../queries";

function formatDay(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d, 12)),
  );
}

/** Festivos, vacaciones de la barbería u horario distinto un día concreto. */
export function OverridesPanel({ overrides, today, editable }: { overrides: ScheduleOverride[]; today: string; editable: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState({ date: "", isClosed: true, startTime: "09:00", endTime: "13:00", reason: "" });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await callAction(saveOverrideAction(form));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const title = form.isClosed ? "Día marcado como cerrado" : "Horario especial guardado";
      if (result.data.affected > 0) {
        toast.warning(title, {
          description: `Ya hay ${result.data.affected} ${result.data.affected === 1 ? "cita reservada" : "citas reservadas"} fuera de ese horario. No se cancelaron: revísalas en Turnos.`,
          duration: 10000,
        });
      } else {
        toast.success(title);
      }
      setForm((f) => ({ ...f, date: "", reason: "" }));
      router.refresh();
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const result = await callAction(deleteOverrideAction({ id }));
      if (!result.ok) toast.error(result.error);
      else {
        toast.success("Se restableció el horario normal de ese día");
        router.refresh();
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {editable ? (
        <form onSubmit={submit} className="flex flex-col gap-4 rounded-xl border bg-card/50 p-4">
          <h3 className="font-medium">Agregar día especial</h3>
          <Field>
            <FieldLabel htmlFor="ov-date">Fecha</FieldLabel>
            <Input id="ov-date" type="date" min={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required className="h-10" />
          </Field>
          <Field orientation="horizontal">
            <Switch id="ov-closed" checked={form.isClosed} onCheckedChange={(v) => setForm({ ...form, isClosed: v })} />
            <FieldLabel htmlFor="ov-closed">Cerrado todo el día (festivo, vacaciones)</FieldLabel>
          </Field>
          {!form.isClosed && (
            <div className="flex items-end gap-2">
              <Field>
                <FieldLabel htmlFor="ov-start">Abre</FieldLabel>
                <Input id="ov-start" type="time" step={900} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="h-10" />
              </Field>
              <Field>
                <FieldLabel htmlFor="ov-end">Cierra</FieldLabel>
                <Input id="ov-end" type="time" step={900} value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="h-10" />
              </Field>
            </div>
          )}
          <Field>
            <FieldLabel htmlFor="ov-reason">Motivo (opcional)</FieldLabel>
            <Input id="ov-reason" placeholder="Ej.: festivo" maxLength={200} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="h-10" />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="self-start" disabled={isPending}>
            {isPending && <Loader2 className="animate-spin" aria-hidden />}
            Guardar día especial
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">Solo el dueño o un administrador puede cambiar los días especiales.</p>
      )}

      <div className="flex flex-col gap-3">
        <h3 className="font-medium">Próximos días especiales</h3>
        {overrides.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            No hay festivos ni horarios especiales programados.
          </p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card/50">
            {overrides.map((o) => (
              <li key={o.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm first-letter:uppercase">{formatDay(o.date)}</span>
                  <span className="text-xs text-muted-foreground">
                    {o.is_closed ? "Cerrado" : `${formatClock(o.start_time!)} – ${formatClock(o.end_time!)}`}
                    {o.reason ? ` · ${o.reason}` : ""}
                  </span>
                </span>
                {editable && (
                  <Button variant="ghost" size="icon" disabled={isPending} onClick={() => remove(o.id)} aria-label="Eliminar día especial">
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
