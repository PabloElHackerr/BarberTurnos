"use client";

import { Loader2, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { callAction } from "@/lib/call-action";
import { weekdayLong } from "@/lib/format";

import { saveWeeklyHoursAction } from "../actions";
import type { WorkingHour } from "../queries";
import { weeklyHoursSchema } from "../schemas";

type Range = { start: string; end: string };
const order = [1, 2, 3, 4, 5, 6, 0]; // lunes primero

function toState(hours: WorkingHour[]) {
  const map: Record<number, Range[]> = {};
  for (const d of order) map[d] = [];
  for (const h of hours) map[h.weekday].push({ start: h.start_time, end: h.end_time });
  return map;
}

/** Horario semanal con descansos (varios tramos por día). */
export function WeeklyHoursEditor({ initial, editable }: { initial: WorkingHour[]; editable: boolean }) {
  const [days, setDays] = useState(() => toState(initial));
  const [saved, setSaved] = useState(() => JSON.stringify(toState(initial)));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const dirty = JSON.stringify(days) !== saved;

  function update(day: number, ranges: Range[]) {
    setDays((d) => ({ ...d, [day]: ranges }));
    setError(null);
  }

  function save() {
    const hours = order.flatMap((d) => days[d].map((r) => ({ weekday: d, start_time: r.start, end_time: r.end })));
    const parsed = weeklyHoursSchema.safeParse(hours);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    startTransition(async () => {
      const result = await callAction(saveWeeklyHoursAction(parsed.data));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(JSON.stringify(days));
      const title = "Horario guardado. Los clientes ya ven los cambios.";
      const { affected } = result.data;
      if (affected > 0) {
        toast.warning(title, {
          description:
            affected === 1
              ? "1 cita ya reservada queda fuera del nuevo horario. No se canceló: revísala en Turnos."
              : `${affected} citas ya reservadas quedan fuera del nuevo horario. No se cancelaron: revísalas en Turnos.`,
          duration: 10000,
        });
      } else {
        toast.success(title);
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="divide-y rounded-xl border bg-card/50">
        {order.map((day) => {
          const ranges = days[day];
          const open = ranges.length > 0;
          return (
            <li key={day} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:p-4">
              <div className="flex w-40 shrink-0 items-center gap-3 sm:pt-1.5">
                <Switch
                  id={`day-${day}`}
                  checked={open}
                  disabled={!editable}
                  onCheckedChange={(v) => update(day, v ? [{ start: "09:00", end: "18:00" }] : [])}
                  aria-label={`${weekdayLong[day]}: ${open ? "abierto" : "cerrado"}`}
                />
                <label htmlFor={`day-${day}`} className="text-sm font-medium capitalize">
                  {weekdayLong[day]}
                </label>
              </div>
              {open ? (
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  {ranges.map((r, i) => (
                    <div key={i} className="flex min-w-0 items-center gap-2">
                      <Input
                        type="time"
                        step={900}
                        value={r.start}
                        disabled={!editable}
                        onChange={(e) => update(day, ranges.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))}
                        aria-label={`${weekdayLong[day]}, tramo ${i + 1}: apertura`}
                        className="h-10 min-w-0 flex-1 px-2 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:w-36 sm:flex-none sm:px-2.5"
                      />
                      <span className="text-sm text-muted-foreground">a</span>
                      <Input
                        type="time"
                        step={900}
                        value={r.end}
                        disabled={!editable}
                        onChange={(e) => update(day, ranges.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))}
                        aria-label={`${weekdayLong[day]}, tramo ${i + 1}: cierre`}
                        className="h-10 min-w-0 flex-1 px-2 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:w-36 sm:flex-none sm:px-2.5"
                      />
                      {editable && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => update(day, ranges.filter((_, j) => j !== i))}
                          aria-label="Quitar tramo"
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      )}
                    </div>
                  ))}
                  {editable && ranges.length < 4 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="self-start text-muted-foreground"
                      onClick={() => {
                        const last = ranges[ranges.length - 1];
                        update(day, [...ranges, { start: last?.end ?? "14:00", end: "19:00" }]);
                      }}
                    >
                      <Plus aria-hidden />
                      Agregar tramo (después de un descanso)
                    </Button>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground sm:pt-2">Cerrado</p>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {editable && (
        <div className="flex items-center justify-end gap-3">
          {dirty && <span className="text-sm text-muted-foreground">Cambios sin guardar</span>}
          <Button onClick={save} disabled={!dirty || isPending}>
            {isPending && <Loader2 className="animate-spin" aria-hidden />}
            Guardar horario
          </Button>
        </div>
      )}
    </div>
  );
}
