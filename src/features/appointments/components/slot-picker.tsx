"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { callAction } from "@/lib/call-action";
import { formatTime } from "@/lib/format";
import { todayYmd, utcToZoned } from "@/lib/dates";
import { cn } from "@/lib/utils";

import { getFreeSlotsAction } from "../actions";

type Props = {
  serviceId: string;
  date: string;
  time: string;
  allowOutsideHours: boolean;
  timeZone: string;
  /** Primera fecha elegible; sin ella se admiten fechas pasadas (registro de clientes sin cita). */
  minDate?: string;
  onDateChange: (date: string) => void;
  onTimeChange: (time: string) => void;
  onAllowOutsideHoursChange: (value: boolean) => void;
  /** Hora actual de la reserva al reprogramar (se muestra aunque esté "ocupada" por ella misma). */
  currentTime?: string;
};

type SlotsState = { key: string; status: "ready" | "error"; times: string[] };

/**
 * Fecha + horarios libres reales (misma función de disponibilidad que la página
 * pública). Con "Fuera del horario" el barbero puede elegir cualquier hora; la
 * base de datos sigue impidiendo cruces con otras citas.
 */
export function SlotPicker(props: Props) {
  const { serviceId, date, time, allowOutsideHours, timeZone } = props;
  const key = `${serviceId}|${date}`;
  const [slots, setSlots] = useState<SlotsState | null>(null);
  // Últimas props para el callback asíncrono (sin re-disparar la carga).
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    if (!serviceId || !date) return;
    let active = true;
    callAction(getFreeSlotsAction({ serviceId, date })).then((result) => {
      if (!active) return;
      const times = result.ok ? result.data.map((iso) => utcToZoned(iso, timeZone).hhmm) : [];
      setSlots(result.ok ? { key, status: "ready", times } : { key, status: "error", times: [] });
      // Una hora preseleccionada (p. ej. desde el calendario) que no está libre se descarta.
      const p = latest.current;
      if (p.time && !p.allowOutsideHours && p.time !== p.currentTime && !times.includes(p.time)) p.onTimeChange("");
    });
    return () => {
      active = false;
    };
  }, [serviceId, date, key, timeZone]);

  const current = slots?.key === key ? slots : null;
  const loading = Boolean(serviceId && date) && !current;
  const times = current?.times ?? [];
  const options = props.currentTime && !times.includes(props.currentTime) ? [props.currentTime, ...times].sort() : times;

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="slot-date">Fecha</FieldLabel>
        <Input
          id="slot-date"
          type="date"
          min={props.minDate}
          value={date}
          onChange={(e) => props.onDateChange(e.target.value)}
          className="h-11 text-base"
          required
        />
      </Field>

      {!allowOutsideHours && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Hora disponible</legend>
          {!serviceId || !date ? (
            <p className="text-sm text-muted-foreground">Elige el servicio y la fecha para ver los horarios libres.</p>
          ) : loading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Buscando horarios libres…
            </p>
          ) : current?.status === "error" ? (
            <p className="text-sm text-destructive">No se pudieron cargar los horarios. Intenta de nuevo.</p>
          ) : options.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {date < todayYmd(timeZone)
                ? "Esa fecha ya pasó. Para registrar una cita ya atendida, activa “Fuera del horario” y escribe la hora."
                : "No hay horarios libres ese día. Prueba otra fecha o activa “Fuera del horario”."}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {options.map((t) => {
                const [h, m] = t.split(":").map(Number);
                const label = formatTime(new Date(Date.UTC(2000, 0, 1, h, m)), "UTC");
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={time === t}
                    onClick={() => props.onTimeChange(t)}
                    className={cn(
                      "h-10 rounded-lg border text-sm tabular-nums transition-colors",
                      time === t
                        ? "border-primary bg-primary text-primary-foreground"
                        : "hover:border-primary/60 hover:bg-accent",
                    )}
                  >
                    {label}
                    {t === props.currentTime && <span className="sr-only"> (hora actual)</span>}
                  </button>
                );
              })}
            </div>
          )}
        </fieldset>
      )}

      {allowOutsideHours && (
        <Field>
          <FieldLabel htmlFor="slot-time">Hora</FieldLabel>
          <Input
            id="slot-time"
            type="time"
            step={300}
            value={time}
            onChange={(e) => props.onTimeChange(e.target.value)}
            className="h-11 text-base"
            required
          />
        </Field>
      )}

      <Field orientation="horizontal">
        <Switch
          id="outside-hours"
          checked={allowOutsideHours}
          onCheckedChange={(v) => {
            props.onAllowOutsideHoursChange(v);
            props.onTimeChange("");
          }}
        />
        <div className="flex flex-col gap-0.5">
          <FieldLabel htmlFor="outside-hours">Fuera del horario</FieldLabel>
          <FieldDescription>
            Para atender antes de abrir o después de cerrar. Igual se impide cruzar con otra cita.
          </FieldDescription>
        </div>
      </Field>
    </div>
  );
}
